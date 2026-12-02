# H · Shipment operations (ship-ops)

*Group H, part 2 of 2 (ship-core owns the shipment list, record page and its other tabs). 2 Dec 2026, stage 1 of 2: the data layer is built and tested; this file is the build checklist for the screens in stage 2.*

Read with: [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §5.6 (grid editor), §5.7 (document surfaces), §10, §12 (definition of done) · [PARALLEL_BUILD.md](../../build/PARALLEL_BUILD.md) · [frontend-patterns.md](../../frontend-patterns.md) and [patterns/patterns.md](../../patterns/patterns.md) (RecordPage tabs, GridEditor, DocumentSurface, ArchiveDialog, ConflictDialog).

| Id | Screen | Type | Route / host | Phase |
|---|---|---|---|---|
| SHP-03d | Booking | Tab | `/shipments/[id]/booking` | C2 |
| SHP-03e | Containers and packing | Tab | `/shipments/[id]/containers` | C2 |
| SHP-06 | Booking | Dialog | from SHP-03d | C2 |
| SHP-07 | Cut-offs | Dialog | from SHP-03d | C2 |
| SHP-08 | Roll-over | Dialog | from SHP-03d | C2 |
| SHP-09 | Container | Dialog | from SHP-03e | C2 |
| SHP-10 | Allocate cargo to containers | Dialog | from SHP-03e | C2 |
| SHP-11 | Packing list builder | Focus | `/shipments/[id]/packing-list` (`app/(focus)/shipments/[id]/packing-list`) | C2 |
| SHP-12 | VGM | Dialog | from SHP-03e (per container) | C2 |
| SHP-13 | Shipping instructions | Focus | `/shipments/[id]/si` (`app/(focus)/shipments/[id]/si`) | C2 |
| SHP-14 | Transport document | Dialog | from SHP-03d (and the Documents tab) | C2 |
| SHP-20 | DG declaration | Focus | `/shipments/[id]/dg-declaration` (`app/(focus)/…`, not in the inventory's route column: proposed) | P1 |

Ownership: `app/(app)/shipments/[id]/booking/**` and `/containers/**` page content (ship-core owns the layout and tab bar), `app/(focus)/shipments/[id]/{packing-list,si,dg-declaration}/**`, `components/shipment-ops/**`, `lib/api/{bookings,containers,vgm,packing-lists,transport-documents,shipping-instructions,dg,shipment-ops}/**`, `messages/en/shipment-ops.json`, `tests/e2e/shipment-ops*.spec.ts`.

---

## 0. Shared facts for every screen here

**Versions and ETags.** Every write under `/shipments/{id}/…` checks the **shipment's** version (`If-Match: W/"<shipment.version>"`, optional on these routes, always sent by us) and answers with the shipment's new ETag. Hooks take `opts.ifMatch`; take it from the shipment record (`ShipmentDetail.version` via ship-core's hook) or, right after a write made here, `useShipmentOpsEtag(shipmentId)`. A 412 opens the ConflictDialog ("Someone else changed this shipment…", reload, re-apply). The SI draft and the DG declaration carry their **own** version (separate resources); their hooks send it automatically.

**Data hooks** (stage 1, done): `lib/api/<domain>/index.ts` exports the hooks below. Mock mode is the default; everything also answers through `callOp("<operationId>")`.

**Errors.** Branch on `err.kind` and `err.code` (never status):

| code (409 unless noted) | Where | Show |
|---|---|---|
| `booking_cancelled` | confirm/cancel | "This booking was cancelled or rejected…" + "Record a new booking" |
| `booking_not_current`, `booking_dead`, `already_sailed` | roll-over | explain, disable Roll over |
| `rollover_unchanged` (422) | roll-over | field error on vessel/voyage/ETD |
| `container_exists` | container dialog | field error on number |
| `container_number_required` | VGM | "Give the container its number first" + Edit container |
| `subject_archived` (kind `archived`) | container writes | "This container was removed" |
| `has_dependents` (kind) | archive container | ArchiveDialog with `err.dependents` (cargo, packing-list packages, sent VGM) |
| `over_allocated` | allocate | inline on the line: "Line 1 has 80 packages left; this would put 81 in" (`details.line_no/what/available/allocated`) |
| `vgm_*` (422: `vgm_required`, `vgm_tare_required`, `vgm_cargo_required`, `vgm_sum_mismatch`, `vgm_not_above_tare`, `vgm_exceeds_max_gross`) | VGM | inline under the calculator |
| `packing_list_final`, `packing_list_empty`, `packing_list_inconsistent` (`details.checks[]`) | packing list | revision-reason dialog / empty state / checks panel |
| `line_not_found`, `container_not_found` (422, `details.row`) | packing list | mark the grid row |
| `illegal_transition`, `transport_document_issued`, `transport_document_number_taken`, `number_required` (422) | transport doc | inline |
| `no_forwarder`, `no_forwarder_contact`, `si_not_drafted`, `si_document_wrong` (422), `first_contact_unconfirmed` (`details.contacts`) | SI send | blocking notice / confirm-first-contact dialog then resend with `confirm_first_contact: true` |
| `dg_declaration_incomplete` (`details.issues`), `dg_declaration_final` | DG | issues list / revision reason |
| 422 `validation` | all forms | `err.fieldErrors` onto fields (`packages.3.weight_unit` → grid cell) |

**Permissions.** Reads: `trade:read`. Writes: `trade:write`. Sending the SI: `trade:write` + `approvals:decide` (the send is the approval). Drafting SI/DGD documents: `documents:write`. Hide write actions with `<Can>`; viewers see everything read-only. Supplier costs never appear here.

**Cut-off time zones.** Every cut-off and ETD/ETA shows the **port's** time (POL zone from the shipment) and, when different, the viewer's: `formatInZones(at, port.timezone)` → "1 Dec, 18:00 IST · 13:30 CET". Countdown with `formatCountdown` (> 48 h neutral, ≤ 48 h warn, ≤ 6 h or missed block, done = ok).

**Numbers.** Weights and volumes are decimal strings (4 places from the API); arithmetic only through `lib/api/shipment-ops/decimal.ts` and `units.ts` (Rec 20: KGM, LBR, TNE, MTQ, CMT…). Display with `formatQuantity({ value, unit })`. Never `Number()` for anything shown, except ratios for progress bars (`ratio()`).

**Global / packs.** Nothing assumes India. Ports, carriers and forwarders come from master data; labels such as "Shipping bill" belong to customs (not here). SI and BL wording follows the letter of credit when there is one (`lc_clauses`, consignee "To the order of …"), not a country default. AWB numbers use the IATA mod-7 check, BL numbers are free text, container numbers ISO 6346 everywhere.

**AI.** Every surface works with AI off. Where an AI twin is listed: `useAiFeature("document_drafting")` (SI/DGD drafting with `ai_assist: true`), `useAiFeature("document_reading")` (read a carrier booking confirmation or BL draft into the form as ghost values, accept per field), `useAiFeature("document_check")` (BL draft vs SI/LC findings). AI-filled fields show "Suggested by AI · 97% confident" and never save themselves.

**Live updates.** The default stream rules refetch the shipment domain for every `shipment.*` event (`shipment.booking_*`, `cutoff_changed`, `container_*`, `vgm_declared`, `packing_list_*`, `transport_document_*`); `lib/api/shipment-ops/stream.ts` adds documents/approvals/messages refetches. Pulse the changed row with `useStreamEvent("shipment.", …)`.

---

## SHP-03d · Booking (tab)

**Purpose.** Everything about the sailing: who carries it, the booking number, vessel/voyage, ETD/ETA, the cut-offs that drive the operation, and what changed (roll-overs, earlier bookings). Plus the transport document (BL/AWB) summary.

**Layout** (desktop 1280+: two columns; phone: stacked cards).
- *Current booking card*: status label (tone `bookingStatusTone`), booking number (mono, copy button), carrier and forwarder chips, vessel · voyage (`vesselVoyage`), IMO (with a check-digit hint from `imoCheck`, warning only), service, ETD → ETA with transit days (`transitDays`), empty pick-up depot, free days origin/destination. Primary action by state: requested/received → **Confirm booking** (SHP-06 confirm mode); confirmed → **Roll over** (SHP-08); none → **Record booking** (SHP-06 create). More menu: Edit (SHP-06), Change status (`nextStatuses`), Cancel booking (reason dialog).
- *Cut-offs panel* (the heart of the tab): `cutoffsOf(booking, facts)` rows sorted by time: kind label, time in port zone + viewer zone, countdown chip, done check (SI sent, VGM all sent, DG final, gated in, docs done). Missed rows in block tone at the top (`nextCutoff`). Edit opens SHP-07. Cut-offs after ETD get a warning (`cutoffsAfterEtd`).
- *Roll-over history*: timeline of `booking.rollovers[]` — from → to vessel/voyage/ETD, reason, who, when, cut-offs before → after (DiffView).
- *Earlier bookings* (`bookingHistory`): collapsed list with status and cancel reason.
- *Transport document card*: current BL/AWB (`currentDocument`), stepper Draft received → Draft approved → Issued → Released (`statusStep`), number, next action button (`nextAction`) → SHP-14.

**Data.** `useBookings(id)` → `list_bookings` `GET /shipments/{shipment_id}/bookings`. `useTransportDocuments(id)` → `list_transport_documents`. Cut-off facts: SI status (`useShippingInstructions`), VGM (`useContainers` + `vgmProgress`), DG (`useDgDeclaration` when the shipment has DG), gate-in from the shipment's ops track. ship-core's `ShipmentDetail.cutoffs` (`CutoffRead[]`) gives the same list server-side.

**Interactions.** Inline edit of a single cut-off time (`useSetCutoff`, optimistic). Keyboard: `B` record/confirm booking, `R` roll over, `E` edit. Copy booking number.

**States.** Loading skeleton matching the cards; no booking → empty state "No booking yet. Record the carrier's booking to start the cut-off clock." + Record booking; cancelled-only history; air shipment: vessel → flight (`voyage_no` is the flight number, vessel hidden), cut-offs labelled for air (doc and cargo acceptance = `doc`, `cy`); archived shipment → read-only; viewer → read-only; 412 conflict dialog; offline banner.

**Roles.** View: `trade:read`. Edit/confirm/roll/cancel/cut-offs: `trade:write`.

**AI twin.** "Read booking confirmation" (document_reading): pick an email/attachment from the shipment's inbox → ghost values in SHP-06 confirm mode (number, vessel, voyage, ETD/ETA, every cut-off) with evidence boxes; accept per field. Exception planner link when a cut-off is at risk ("What could miss the vessel?").

**Global.** Times in port zone; carriers worldwide; no Indian defaults (empty depot free text).

**Acceptance.**
1. EXP-0418: cut-offs list DG (≤ 6 h, block) first, then SI, documents, VGM, CY with countdowns; times shown in IST and the viewer's zone.
2. Change the VGM cut-off inline → row moves, countdown updates, History shows `cutoff_changed`.
3. Stale ETag → conflict dialog; reload keeps the user's edit offered again.
4. EXP-0415 shows one roll-over (MSC Aurora 2644W → MSC Gülsün 2648W, reason) and a cancelled earlier CMA CGM booking.
5. Phone 390 px: cards, sticky bottom "Roll over", no horizontal scroll.

---

## SHP-06 · Booking (dialog)

**Purpose.** Record a booking request or the carrier's confirmation, edit it, or confirm it.

**Layout.** Drawer (md) on desktop, full-screen sheet on phone. Modes: *Record* (create), *Confirm* (carrier's confirmation pre-filled by `confirmDefaults`), *Edit*. Sections: Parties (carrier picker, forwarder picker — at least one), References (booking request ref, booking number — required in Confirm, service contract, service code), Sailing (vessel, IMO, voyage/flight, ETD, ETA), Cut-offs (the five, inline; or "Set later"), Equipment (empty pick-up depot, free days origin/destination 0–365), Status (Record: requested/received/confirmed).

**Data.** `useCreateBooking` → `add_booking` `POST /shipments/{shipment_id}/bookings` (body `BookingCreateInput`; status defaults to requested; becomes current, earlier bookings kept). `useUpdateBooking` → `update_booking` `PATCH …/bookings/{booking_id}` (send only changed fields: `bookingPatch`). `useConfirmBooking` → `confirm_booking` `POST …/confirm` (`BookingConfirm`, `booking_number` required). `useCancelBooking` → `cancel_booking` `POST …/cancel {reason}`.

**Validation** (client, then server): `validateBookingForm(values, { requireNumber, requireParty })` → `imo_format`, `free_days_range`, `eta_before_etd`, `carrier_or_forwarder`, lengths. Server 400 "ETA can't be before ETD." / "Choose the carrier or the forwarder." map to the same fields.

**States.** Saving (button busy, form locked), 422 field errors, 409 `booking_cancelled` (Confirm on a dead booking), 412, permission-hidden.

**AI twin.** "Fill from confirmation" (document_reading) as in SHP-03d; "Draft with AI" off → manual only.

**Acceptance.** Record a booking for EXP-0421 with Maersk, ETA before ETD shows the field error; confirm with number "MAEU…" → status Confirmed, current; cancel requires a reason; IMO with a wrong check digit warns but saves.

---

## SHP-07 · Cut-offs (dialog)

**Purpose.** Set or clear the five cut-offs: SI, VGM, DG, CY (gate-in / cargo acceptance), Documents.

**Layout.** Small dialog: one row per kind (`CUTOFF_KINDS`), date-time input in the **port's** zone (label shows the zone), "Clear" per row, preview of the countdown and tone; DG row only when the shipment carries DG (`hasDangerousGoods`). Warning when after ETD.

**Data.** `useSetCutoff` → `set_cutoff` `PUT /shipments/{shipment_id}/bookings/{booking_id}/cutoffs/{kind}` `{at | null}` one call per changed row (optimistic; unchanged rows not sent; a no-op keeps the version).

**Acceptance.** Change SI and VGM, clear CY → three PUTs, list re-sorts; times entered in Asia/Kolkata display correctly for a viewer in Europe/Berlin.

---

## SHP-08 · Roll-over (dialog)

**Purpose.** The carrier rolled the cargo: new vessel, voyage and ETD with the reason; history kept; cut-offs move with the ETD.

**Layout.** Dialog: From (current vessel/voyage/ETD, read-only) → To (vessel, IMO, voyage, ETD, ETA optional), "Move cut-offs with the ETD" switch (default on, `shift_cutoffs`), per-cut-off overrides, Reason (required, ≤ 500). Live preview from `rolloverPreview`: shift ("+3 days"), each cut-off before → after, new ETA.

**Data.** `useRollOverBooking` → `rollover_booking` `POST …/bookings/{booking_id}/rollover` (`BookingRolloverInput`).

**Validation.** `validateRollover(booking, values, opsState)` → `booking_not_current`, `booking_dead`, `already_sailed`, `rollover_unchanged`, required fields, `eta_before_etd`.

**Acceptance.** EXP-0418 roll to "Clorinda 0452W" +7 days → all cut-offs +7 days, history row added, planned Sailed/Arrived milestones follow (ship-core timeline). EXP-0402 (sailed): Roll over disabled with "The cargo has sailed".

---

## SHP-03e · Containers and packing (tab)

**Purpose.** The boxes and what's in them: numbers, types, seals, VGM; how the cargo lines are allocated; the packing-list summary.

**Layout.**
- *Summary bar*: containers count and TEU (`totalTeu`), packages allocated / total, VGM progress (`vgmProgress`: submitted/declared/unnumbered) against the VGM cut-off countdown, packing list state (`packingSummary`: none/draft/final, blocking/warning counts).
- *Container cards* (grid ≥ 1024, list on phone): number in marking layout (`formatContainerNumber`, mono), size/type (`shortTypeLabel` + description tooltip), seals chips, tare, reefer setting, load bars (`containerLoad`: payload and volume vs typical; overweight warns "check the CSC plate"), contents rows (line no, description, packages, gross), VGM chip (missing / declared / sent, method, weight). Actions: Edit (SHP-09), Declare VGM (SHP-12), Allocate (SHP-10), Remove (archive).
- *Allocation table*: per cargo line (`allocationByLine`): packages packed / total, remaining, gross allocated, over-allocation flag; "Allocate cargo" (SHP-10).
- *Packing list card*: totals declared vs computed, checks summary, **Open packing list** (SHP-11), Finalize when `can_finalize`.
- LCL/air shipments: containers section collapses to "Packed by the carrier/consolidator" with packing list only.

**Data.** `useContainers(id)` → `list_containers` `GET /shipments/{shipment_id}/containers` (contents + current `vgm_declaration`). `usePackingList(id)` → `get_packing_list`. Lines from ship-core (`ShipmentDetail.lines` / `list_lines`). Archive: `useArchiveContainer` → `archive_container` `DELETE …/containers/{container_id}` (409 `has_dependents` → ArchiveDialog listing cargo, packing-list packages, sent VGM; pre-check with `archiveDependents`).

**States.** No containers: "Add the containers from the booking" + Add container; unnumbered containers flagged "Number needed for VGM"; archived container hidden (Archived toggle for owners/admins); optimistic moves; 412; viewer read-only.

**Roles.** As §0.

**AI twin.** "Read the container list" (document_reading) from the carrier's release order / CY receipt → numbers, seals, tare as ghost values (ISO 6346 check runs on them).

**Acceptance.** EXP-0418 shows 2 × 20′ GP (2 TEU), HLXU… numbers with valid check digits, container 1 VGM declared not sent, container 2 missing seal and VGM; removing container 1 shows the dependents dialog; EXP-0433 starts empty.

---

## SHP-09 · Container (dialog)

**Purpose.** Add or edit a container: number (ISO 6346 check), size/type, seals, tare, reefer settings, booking.

**Layout.** Drawer: Number (live check: `validateContainerNumber` — format/category/check digit; "Check digit should be 3" with one-click fix; remainder-10 warning), Size/type (combobox of ISO codes and trade aliases, `describeContainerType` description), Seals (chips; paste a list → `parseSeals`; max 10), Tare + unit, Max gross (CSC, for VGM), Reefer switch (auto-on for reefer types) + set temperature (−70…40 °C), Booking (current by default).

**Data.** `useCreateContainer` → `add_container` `POST /shipments/{shipment_id}/containers` (body from `toContainerCreate`). `useUpdateContainer` → `update_container` `PATCH …/containers/{container_id}`.

**Validation.** `validateContainerForm(values, others)` → number codes, `container_exists`, type codes, seal codes, weights need a unit, reefer range; warnings `check_digit_ten`, `reefer_type_mismatch`.

**Acceptance.** Typing `csqu 305438 4` shows "Check digit should be 3"; `40HC` resolves to 45G1 "40 ft 9 ft 6 in: General purpose…"; a duplicate number is refused; reefer 22R1 requires a temperature.

---

## SHP-10 · Allocate cargo to containers (dialog)

**Purpose.** Assign cargo lines (or package counts and weights) to containers; move cargo between containers.

**Layout.** Wide dialog / full-screen on phone. Matrix: rows = cargo lines (line no, description, packages, gross), columns = containers; cells = packages (gross/net auto pro rata via `proRata`, editable). Footer per container: load bars (`containerLoad`); per line: remaining (`allocationByLine`), over-allocated in block tone. Actions: **Fill containers** (`planAllocation`: fills in order up to the typical payload, never splits packages; shown as a proposal to accept), Move (drag a cell value to another container on desktop; "Move to…" menu on phone), Clear.

**Data.** `useAddContent` → `add_container_content` `POST …/containers/{container_id}/contents`; `useUpdateContent` → `update_container_content` `PATCH …/contents/{content_id}` (counts/weights, or `container_id` to move); `useRemoveContent` → `remove_container_content` `DELETE …/contents/{content_id}`. Each cell change is one call (optimistic); a 409 `over_allocated` rolls that cell back and shows the server's numbers.

**Validation.** `validateContent`: weights need a unit, gross ≥ net, volume needs a unit, packages 0–1,000,000; `overAllocation(line, contents)` client-side before sending.

**Acceptance.** EXP-0433: Fill containers on one 40′ HC allocates 360 + 240 cartons; entering 61 more for line 1 shows "Line 1 has 360 packages; this would put 361 in" and nothing changes; moving cargo between EXP-0418's containers updates both cards and the packing-list checks.

---

## SHP-11 · Packing list builder (focus)

**Purpose.** The packing list as package ranges per cargo line and container: numbers, marks, batches, pallets, quantity, net/gross per package, dimensions or volume; totals with override; draft → final (drafts the PL document).

**Layout** (focus layout, full width). Header: shipment ref, status chip (Draft / Final rev N), Save (⌘S), **Finalize** (primary when `can_finalize`), more: Revise (final → reason dialog), Export (PL document via compose after finalize). Body:
- *GridEditor* (F0 patterns §4) columns: Line (select of cargo lines), Container (select of numbered containers), From, To, Count (computed `rowCount`), Package type, Marks, Batch, Pallet no, Qty/pkg + unit, Net/pkg, Gross/pkg + weight unit, L × W × H + unit **or** Volume/pkg + unit, computed Net kg / Gross kg / m³ (`rowTotals`). Paste from Excel with aliases (`from`, `to`, `nw`, `gw`, `cbm`, `batch`, `pallet`). Cell errors from `validateRow` codes. Row tools: Split range (`splitRow`), Renumber (`renumber`), Add from suggestion (`rowsFromSuggestion` with `nextPackageNumber`).
- *Suggestions rail*: `packing_list.suggestions[]` (product packings per line) → "Add 80 drums of 180 kg".
- *Totals bar* (sticky): packages, net kg, gross kg, m³ computed; declared totals override (net/gross/volume) with required reason (`validatePackingList` → `override_reason_required`, `gross_total_below_net`).
- *Checks panel*: `checks[]` grouped blocking/warning with the backend's codes (`no_packages`, `line_packages_mismatch`, `line_weight_mismatch`, `container_contents_mismatch`, `package_unallocated`, `package_number_gap`, `line_quantity_differs`, `total_overridden`); clicking a check selects the rows. Live client assessment (`assessPacking`) while editing, server's on save.
- Shipping marks and notes text areas.

**Data.** `usePackingList` → `get_packing_list` `GET /shipments/{shipment_id}/packing-list`; `useSavePackingList` → `save_packing_list` `PUT …/packing-list` (whole list, `toWrite`); `useFinalizePackingList` → `finalize_packing_list` `POST …/packing-list/finalize` (returns the PL document and its approval).

**States.** Never saved (`exists: false`): empty grid with suggestions; final: read-only with "Revise" (reason → back to draft); finalize refused → checks panel opens on the blocking ones; 422 rows → cells marked from `fieldErrors` (`packages.<i>.<field>`); unsaved-changes guard; offline: keep the draft locally until back.

**Roles.** Edit/finalize: `trade:write`.

**AI twin.** "Draft with AI" (document_drafting): proposes rows from the lines, product packings and container allocation as ghost rows; or "Read a packing list" (document_reading) from the supplier's Excel/PDF → rows to review.

**Acceptance.** EXP-0418 opens with 2 ranges, no checks, Finalize enabled → final rev 1 with a PL document awaiting approval; change range 41–80 to 41–70 → line and container mismatches block finalize; override gross with a reason shows a "total overridden" warning; paste 20 rows from Excel with headers maps columns; phone: rows as cards, totals sticky at the bottom.

---

## SHP-12 · VGM (dialog)

**Purpose.** Declare a container's verified gross mass (SOLAS VI/2): method 1 (weighbridge) or method 2 (sum of parts); signatory; creates the VGM declaration document.

**Layout.** Dialog: method segmented control with one-line explanations; unit KGM/LBR; Method 1: weighed VGM, weighing place, time, ticket; Method 2: cargo mass (pre-filled from the container's contents gross, `contentsGross`), packing/securing material, tare (pre-filled from the container, `tareIn`), method approval reference (certificate). Max gross (CSC). *Calculator panel* updates live (`tryComputeVgm`): VGM, and for method 1 "expected from tare + contents" and the difference (`differenceShare` → "differs by 0.2%", information only). Signatory name (printed in capitals, `signatoryPrintName`), position, signed at; "Sent to the carrier at" (submitted_at; empty = declared, not yet sent).

**Data.** `useDeclareVgm` → `declare_vgm` `POST /shipments/{shipment_id}/containers/{container_id}/vgm` (`VgmDeclareInput` via `toVgmDeclare`); result has `expected_gross_mass`, `difference`, `document_id`, `approval_id` (the VGM document goes to Approvals before it's sent).

**Validation.** `validateVgmForm` (method 1 needs VGM, approval reference only for method 2, positive masses, no future times, signatory ≥ 2 characters); server 422 codes in §0.

**AI twin.** "Read weighbridge ticket" (document_reading) → VGM, time, place, ticket number with evidence.

**Acceptance.** EXP-0418 container 2, method 2 with 120 kg packing → 10,150.0000 kg (tare 2,230 + cargo 7,800 + 120); above 30,480 refused with the CSC message; unnumbered container shows "Give the container its number first"; declaring both containers with a send time marks the VGM cut-off done.

---

## SHP-13 · Shipping instructions (focus)

**Purpose.** The SI to the forwarder: pre-filled shipper, consignee, notify, cargo, marks, containers, BL type and originals, LC wording; editable; drafted as a document; sent to the forwarder (the person's send is the approval).

**Layout** (DocumentSurface, F0 patterns §5): left = form, right = preview of the SI document (compose preview when the documents domain exposes it; until then our own read-only rendering of the SI fields).
- Parties: Shipper, Consignee (LC: "To the order of …" locked hint), Notify, Also notify (multi-line blocks).
- Transport document: type (BL/AWB/CMR/CIM), BL form (order/straight/sea waybill), originals, copies, freight prepaid/collect and payable at.
- Sailing (read-only from booking): booking number, vessel/voyage, POL, POD, place of receipt/delivery (editable).
- Cargo (read-only from lines) and containers (numbers, seals, packages, gross, VGM).
- Shipping marks, LC clauses (LC number + `lc_clauses`), special instructions.
- Edited fields show a dot and "Reset to master data" (`edited_fields`).
- *Readiness list* (`siIssues`): blocking (consignee, notify for to-order, forwarder, BL form, drafted document current — `siDocumentStale`) and warnings (booking, unnumbered containers, seals, VGM, LC originals / BL form, missing weights).
- Footer: Save (⌘S), **Draft SI document** (compose), **Send to forwarder** (opens the send sheet: recipients from the forwarder's contacts — channel email/WhatsApp, subject default `defaultSubject`, body, schedule, then "Approve & send" → undo countdown "Sending in 0:30 · Undo").

**Data.** `useShippingInstructions` → `// MOCK: GET /shipments/{shipment_id}/shipping-instructions`; `useSaveShippingInstructions` → `// MOCK: PUT …/shipping-instructions` (own version); `useDraftShippingInstructions` → `generate_document` `POST /documents/generate {type: "SI", shipment_id, ai_assist}`; `useSendShippingInstructions` → `send_shipping_instructions` `POST /shipments/{shipment_id}/send-shipping-instructions` (`ShippingInstructionsSendInput`). Undo: messages domain (`undo` `POST /outbox/{outbox_item_id}/undo`).

**States.** Sent: banner "Sent to BlueWave Logistics · 2 h ago" with the message link; edits after sending → "Changed since sent: draft and send again"; first contact → confirm dialog listing the new contacts, resend with `confirm_first_contact`; no forwarder → blocking notice with link to the shipment's parties; viewer read-only; `approvals:decide` missing → Send hidden, "Ask an owner to send".

**AI twin.** "Draft with AI" (document_drafting, `ai_assist: true`) fills special instructions and wording from the LC and buyer rules; "Check against LC" (document_check) lists clause mismatches.

**Acceptance.** EXP-0415 (LC): consignee "To the order of Nordbank Hamburg AG", order BL, 3/3 originals, LC clause shown; setting originals to 2 warns "the LC asks for 3"; EXP-0421: send → "Draft the SI first" → draft → send → first-contact confirm for Carlos Ortega → queued with undo; EXP-0415 by email → "no contact with an email address", by WhatsApp works.

---

## SHP-14 · Transport document (dialog)

**Purpose.** The BL/AWB record: draft received → approved by us → issued by the carrier → released; number, on-board date, originals, telex release.

**Layout.** Drawer with a stepper (`STATUS_ORDER`) and one primary action (`nextAction`): *Approve draft* (after checking it — link to the BL draft document and the document check findings), *Record issue* (number required if not known — `issueNeedsNumber`; issue date, place, on-board date, originals/copies, issued copy upload), *Release* (method from `releaseMethodsFor` with a default from the payment terms `defaultReleaseMethod`; reference; released to; time). Fields: type (default from mode `defaultTypeForMode`), level master/house (`documentCode` HBL/HAWB), number (AWB check `validateAwbNumber`, printed as `formatAwbNumber`), BL form (BL only), freight terms (hint from Incoterm `freightTermsForIncoterm`), originals/copies, issuer, amendment notes, notes. LC hints (`lcConflicts`). After issue only notes and the issued copy are editable (`editableFields`); editing a printed field on an approved draft warns "This sends the draft back for approval" (`updateResetsApproval`).

**Data.** `useTransportDocuments` / `useTransportDocument` → `list_transport_documents`, `get_transport_document`; `useCreateTransportDocument` → `create_transport_document` `POST /shipments/{shipment_id}/transport-documents`; `useUpdateTransportDocument` → `update_transport_document` `PATCH …/{transport_document_id}`; `useApproveTransportDraft` → `approve_transport_document_draft` `POST …/approve-draft`; `useIssueTransportDocument` → `issue_transport_document` `POST …/issue`; `useReleaseTransportDocument` → `release_transport_document` `POST …/release`.

**AI twin.** "Read BL draft" (document_reading) → fields + evidence; "Check BL draft" (document_check) against SI, invoice, packing list and LC → findings (EXP-0409: consignee address and net weight mismatch).

**Acceptance.** EXP-0415: approve → issue (place, on-board) → release by bank presentation; jumping to issue from draft is impossible (409 explained); EXP-0397 issued: number field locked, notes editable; AWB `176-12345676` shows "check digit should be 5".

---

## SHP-20 · DG declaration (focus, P1)

**Purpose.** The dangerous goods declaration (IMDG 5.4.1) built from the products' DG data, packages and containers; signed; drafts the DGD document.

**Layout.** Focus page: header with DG cut-off countdown; per DG line card: the dangerous goods description in IMDG order (`dgDescription`: "UN 1173, ETHYL ACETATE, 3, PG II, (-4 °C c.c.)"), technical name (required for N.O.S.), limited quantity switch, net quantity + unit, packages, gross kg, EmS, marine pollutant, containers (from allocation); summary by class (`grossByClass`); emergency contact (name, 24 h phone), signatory and place, container packing certificate name (IMDG 5.4.2), additional information. Issues list (`validateDgDeclaration` / `validateDgLine`). Footer: Save, **Finalize & draft DGD** (→ document + approval), Revise (reason).

**Data.** `useDgDeclaration` → `// MOCK: GET /shipments/{shipment_id}/dg-declaration`; `useSaveDgDeclaration` → `// MOCK: PUT …/dg-declaration` (own version); `useFinalizeDgDeclaration` → `generate_document` `POST /documents/generate {type: "DGD", shipment_id}` then re-read; product data `useProductDangerousGoods` → `get_dangerous_goods` `GET /products/{product_id}/dangerous-goods`.

**States.** No DG on the shipment → "No dangerous goods on this shipment" (link to products' DG data); final → read-only + Revise; 409 incomplete → issues; DG data missing on a product → link to PRD-03d.

**AI twin.** "Check against SDS" (document_check): UN number, class and packing group vs the safety data sheet (the canvas's "checked the DGD against the SDS").

**Acceptance.** EXP-0418: one line UN 1173 class 3 PG II in 2 containers; finalize refused until a signatory is given; then final with a DGD awaiting approval and the DG cut-off done.

---

## Stage-1 inventory (what exists now)

| Domain | Files | Endpoints (operationId) | MOCK endpoints |
|---|---|---|---|
| bookings | `lib/api/bookings/{types,logic,api,mock,adapter,hooks,index}.ts` | list_bookings, add_booking, update_booking, confirm_booking, cancel_booking, set_cutoff, rollover_booking | — |
| containers | `lib/api/containers/{types,iso6346,logic,api,mock,adapter,hooks,index}.ts` | list_containers, add_container, update_container, archive_container, add_container_content, update_container_content, remove_container_content | — |
| vgm | `lib/api/vgm/…` | declare_vgm | — |
| packing-lists | `lib/api/packing-lists/…` | get_packing_list, save_packing_list, finalize_packing_list | — |
| transport-documents | `lib/api/transport-documents/…` | list/get/create/update_transport_document, approve_transport_document_draft, issue_transport_document, release_transport_document | — |
| shipping-instructions | `lib/api/shipping-instructions/…` | send_shipping_instructions, generate_document (SI) | GET/PUT /shipments/{id}/shipping-instructions |
| dg | `lib/api/dg/…` | generate_document (DGD), get_dangerous_goods | GET/PUT /shipments/{id}/dg-declaration |
| shared | `lib/api/shipment-ops/{decimal,units,context,fixtures,seed,state,errors,adapter,hooks,stream,ids,index}.ts` | — | — |

SHIP-CORE-STANDIN: `lib/api/shipment-ops/context.ts` serves 8 synthetic shipments (Germany, USA, Netherlands, Korea, UAE, Brazil, Kenya by air, Vietnam) until ship-core plugs its store in with `setShipmentContextSource()`; `shipmentOpsSnapshot(id)` gives ship-core the bookings, containers and cut-offs for its `GET /shipments/{id}` mock, and `onShipmentVersion()` keeps the shipment ETag in step.

---

## Stage 2 (screens built, 2 Dec 2026)

| Id | Implemented in | Route |
|---|---|---|
| SHP-03d Booking | `components/shipment-ops/booking-tab.tsx` (`BookingPage` = header + `BookingTab`) | `app/(app)/shipments/[id]/booking/page.tsx` |
| SHP-03e Containers and packing | `components/shipment-ops/containers-tab.tsx` (`ContainersPage` = header + `ContainersTab`) | `app/(app)/shipments/[id]/containers/page.tsx` |
| SHP-06 Booking | `components/shipment-ops/booking-drawer.tsx` (`BookingDrawer`, `CancelBookingDialog`, `OpsPartyField`) | from SHP-03d (B, E) |
| SHP-07 Cut-offs | `components/shipment-ops/cutoffs-dialog.tsx` + inline per-row edit in `booking-tab.tsx` | from SHP-03d |
| SHP-08 Roll-over | `components/shipment-ops/rollover-dialog.tsx` | from SHP-03d (R) |
| SHP-09 Container | `components/shipment-ops/container-drawer.tsx` | from SHP-03e (N) |
| SHP-10 Allocate | `components/shipment-ops/allocate-dialog.tsx` | from SHP-03e (A) |
| SHP-11 Packing list builder | `components/shipment-ops/packing-list-screen.tsx` | `app/(focus)/shipments/[id]/packing-list/page.tsx` |
| SHP-12 VGM | `components/shipment-ops/vgm-dialog.tsx` | from SHP-03e |
| SHP-13 Shipping instructions | `components/shipment-ops/si-screen.tsx` | `app/(focus)/shipments/[id]/si/page.tsx` |
| SHP-14 Transport document | `components/shipment-ops/transport-document-drawer.tsx` | from SHP-03d |
| SHP-20 DG declaration | `components/shipment-ops/dg-screen.tsx` | `app/(focus)/shipments/[id]/dg-declaration/page.tsx` |

Shared: `components/shipment-ops/shared.tsx` (If-Match + 412 re-apply flow `useOpsWrite`, error copy by code, port-zone times, `qty`), `use-cutoffs.ts`. Screens resolve the route's ref with `useShipmentFacts(ref)` (`lib/api/shipment-ops/facts.ts`: mock stand-in, http `lookup_record` + `get_shipment` + ports/parties/LC). AI twins use `DraftWithAiButton` with fixtures in `lib/api/shipment-ops/ai-drafts.ts` (`booking_confirmation`, `container_release`, `weighbridge_ticket`, `packing_list`); BL draft, LC and SDS checks are gated by `document_check`.

**For ship-core.** The tab pages render their own `PageHeader` (one `<h1>`) with a Booking/Containers switch until the record page's layout owns the header and tab bar. When it does, render `<BookingTab facts={…} />` / `<ContainersTab facts={…} />` inside it and drop `OpsTabHeader`.

Tests: `components/shipment-ops/__tests__`, `lib/api/shipment-ops/__tests__/facts.test.tsx`, `lib/api/shipping-instructions/__tests__/undo.test.ts`, e2e `tests/e2e/ship-ops.spec.ts` (samples `tests/e2e/samples/ship-ops.json`).

## Completion audit (2 Dec 2026)

- Closed or cancelled shipments (`ShipmentDetail.status`, mapped into `OpsShipment.status`) are read-only on every ops screen: `useOpsCanWrite(facts)` replaces the bare `trade:write` check and `ClosedNotice` says why. Stand-in fixture EXP-0379 (closed, released BL).
- SHP-14 "Read BL draft" / "Read AWB draft" (document_reading, fixture `bl_draft`) fills type, number, BL form, freight and originals in the create form.
- SHP-07 rows: countdown beside the label (the `Countdown` primitive), Clear inline with the inputs. SHP-08: From → To sailing strip, changed cut-offs emphasised in the preview. SHP-10 on phone: one card per cargo line with a row per container (the matrix is for md+). BL/AWB rail card uses a vertical stepper.
- Air/LCL summary shows the cargo's package count instead of "packed into containers".
