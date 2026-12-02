# J · Customs and government

*Module spec, 2 Dec 2026 (stage 1 of the parallel build). The build checklist for screens CUS-01…CUS-07. Data layer: `lib/api/customs` (done, tested); strings: `messages/en/customs.json`. Read with [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §5, §7, §12 and [frontend-patterns.md](../../frontend-patterns.md).*

## What this module is

The exporter (or importer) records what its customs broker filed and what customs did. **Nothing is filed with a government system from EximFlow** (backend hard rule 9, plan §6.8 "never automatic: filing with a government"). The declaration is generic; its country pack says which fields, number and office shapes and event kinds apply. India has the detailed shipping bill and bill of entry; the US (EEI), EU members (export declaration MRN/EAD), UAE, Mexico (pedimento), Kenya, Japan, Canada and the global pack serve their declaration types with the generic schema today, and grow fields as their packs do, **without UI changes** (one PackForm renderer, plan §7).

Navigation: *Ship › Customs* (`/customs`), and the shipment page's *Customs* panel (`/shipments/[id]/customs`). Screen ids go at the top of each screen component (`// CUS-01 Customs declarations`).

## Data layer (built)

`import { … } from "@/lib/api/customs"`

| Hook | Operation (openapi `operationId`, path) | Used by |
|---|---|---|
| `useDeclarationTypes({country, direction})`, `useDeclarationType(country, code)` | `list_customs_declaration_types` · `GET /customs-declaration-types` | CUS-04, CUS-05, CUS-06, CUS-07 |
| `useCustomsDeclarations(query)` (cursor list: `.items`, `.loadMore()`, `.hasMore`) | `list_customs_declarations` · `GET /customs-declarations?type=&status=&shipment_id=&country=` | CUS-01, CUS-02 |
| `useCustomsDeclaration(id)` | `get_customs_declaration` · `GET /customs-declarations/{id}` | CUS-04/06/07 |
| `useCreateDeclaration()` | `create_customs_declaration` · `POST /customs-declarations` (Idempotency-Key) | CUS-04/06/07 |
| `useUpdateDeclaration(id)` (optimistic) | `update_customs_declaration` · `PATCH …/{id}` (If-Match) | CUS-04/06/07 |
| `useAddDeclarationEvent(id)` (optimistic status) | `add_customs_declaration_event` · `POST …/{id}/events` | CUS-05 |
| `useCancelDeclaration(id)` (optimistic) | `transition_customs_declaration` · `POST …/{id}/transitions {to: cancelled, reason}` (If-Match) | CUS-04/06/07 |
| `useCustomsJob(shipmentId)` | `get_customs_job` · `GET /shipments/{id}/customs-job` | CUS-02 |
| `useSaveCustomsJob(shipmentId)` (optimistic, exact totals) | `put_customs_job` · `PUT /shipments/{id}/customs-job` (If-Match `W/"0"` first time) | CUS-02 |
| `useAddCustomsChecklist(shipmentId)` | `add_customs_checklist` · `POST /shipments/{id}/customs-job/checklists` (multipart: `file` or `document_id`, `note`) | CUS-03 |
| `useDecideCustomsChecklist(shipmentId)` (optimistic) | `decide_customs_checklist` · `POST …/checklists/{version_no}/decision` | CUS-03 |

Pure logic (`lib/api/customs/logic.ts`): `validateDeclaration` (the server's pack validation: every issue at once, errors block, warnings show), `declarationFieldSpecs` + `formValues`/`withFormValues` (PackForm fields from the type), `packFormFields` (line fields), `formFrom` / `createBody` / `updateBody` (only changed fields; removed `data` keys sent as null; asks the server to recompute the base value when value or rate change), `inputFromForm`, `prefillFromInvoice`, `computeValues` / `baseValueOf` (value × rate in the customs currency, exact), `eventRefusal` / `availableEvents` / `statusAfterEvent`, `cancelRefusal`, `lockedFields`, `declarationRow` / `matchesDeclarationFilter` / `registerTotals`, `chargeTotals` / `chargeIssues` / `jobPutBody` / `jobStage`, `latestChecklist` / `decisionRefusal`, `compareChecklist` / `correctionsFrom`, `issuesFromError` / `issuesByField`.

Mock mode serves all of it with the backend's rules (see `lib/api/customs/mock.ts` header), synthetic data from India, the US (Houston → Veracruz EEI) and Germany (Hamburg → Mombasa MRN), and emits `customs_declaration.*`, `customs_job.*`, `customs_checklist.*` and `shipment.updated` on the mock stream. Stream rules registered: `customs_declaration.` → `["customs-declarations"]`, `["shipments"]`; `customs_job.`/`customs_checklist.` → `["shipments"]`.

Roles: reads need `trade:read` (every role); every write needs `trade:write` (owner, admin, sales, operations, purchasing). Finance and viewer read only: hide write actions with `<Can permission="trade:write">`.

## Shared states (every screen)

Loading: the pattern's skeleton (rows / record / form). Empty: one line + primary action (copy in `register.empty`). Error: `ErrorPanel` by kind. Conflict (412): `useRecordWrite` → ConflictDialog, field by field. Cancelled declaration: read-only with the reason in a banner (`ArchivedBanner` style, tone neutral). Closed shipment: read-only, `guards.shipment_closed`. Offline: banner; writes queue nothing (they fail with the retry affordance). Permission-hidden: actions absent, data visible. Cost-hidden: not applicable (charges are customs costs: show only with `finance:read` or `trade:write`; viewers see "Hidden for your role"). AI off: AI slots hidden, manual path unchanged. Phone (360–430): tables → cards, dialogs → full-screen sheets, sticky bottom action, targets ≥ 44 px. RTL: logical properties; numbers, codes (SB no., port code, MRN) stay LTR (`.mono`).

---

## CUS-01 · Customs declarations (register) — Page `/customs`

**Purpose.** Every declaration across shipments with its clearance and exit, so the team sees what is filed but not cleared (chase the broker), cleared but not exited (EGM pending: India IGST refunds wait for it) and which scheme benefits were claimed.

**Layout.** `ListPage` (screen `CUS-01`, title `register.title`), quick filters `register.filters.*` (Awaiting clearance · Awaiting exit · Drafts · Done · Cancelled), search on number and shipment ref, filter builder: type (pack-aware label via `packTerm(country, "exportDeclaration")`), country, status, date range, office. Views: Table (default) and Board by `step` (draft → filed → cleared → exited; read-only board: moves happen through CUS-05). `DataTable` columns: Number (ref chip, mono) · Type (`type_name`) · Date · Office · Shipment (ref chip → `/shipments/{id}`) · Value (`MoneyText`, FOB/CIF basis in the header from `value_basis`) · Customs value (`base_value` in `base_currency`, sum in the footer via `registerTotals`) · Rate · Cleared · Exited (with `exit_ref`) · Schemes (`flags`: RoDTEP, Drawback, Licence, IGST status, from the pack's `facts`) · Status (`StatusLabel` tone from `progress()`). Row warning dot when `warnings.length` (e.g. "Shipping bill number is unusual"). "Stuck" chip (`stuck`: filed > 3 days, not cleared) in warn tone.

**Data.** `useCustomsDeclarations(list.apiQuery)` → `declarationRow(d, today)`; filters `type`, `status`, `shipment_id`, `country` map directly (server); quick filters by `matchesDeclarationFilter` for the ones the API can't express (awaiting exit = `status=cleared` + export).

**Interactions.** Row opens CUS-04/06/07 (drawer on desktop, full-screen sheet on phone). Primary "Record declaration" opens a shipment picker, then CUS-04 for the shipment's pack and direction. Row actions: Record event (CUS-05, only when `availableEvents` is non-empty), Open shipment. Export (XLSX/CSV) with the columns shown.

**AI twin.** None on the register. The Compliance desk may surface "filed 4 days, no LEO" as a follow-up proposal (Approvals); the register only shows the chip.

**Global.** Mixed countries in one list: the type name is the pack's ("Shipping bill", "Electronic Export Information (AESDirect)", "Export declaration (MRN / EAD)"); values in each declaration's own currency, customs value in its `base_currency` (INR, USD, EUR…), footer totals per currency, never converted silently.

**Acceptance.** Filters round-trip in the URL; EXP-0418's shipping bill shows LEO and EGM dates and RoDTEP/Drawback flags; the US EEI and the German MRN appear with their own type names and currencies; footer totals are exact per currency; viewer sees no "Record declaration".

## CUS-02 · Customs broker job — Panel `/shipments/[id]/customs`

**Purpose.** One place per shipment for the broker (India: CHA): who it is, which documents went to them and when, their charges, the checklist versions and their decision, and the shipment's declarations.

**Layout.** A tab/panel inside the shipment record (owned by H; this module provides `components/customs/customs-panel.tsx`). Header line: broker (`PartyChip`), broker job ref, stage (`jobStage` → `job.stage.*`). Sections: *Documents sent* (rows: document chip, sent on, via, note; "Add document sent" picks from the shipment's documents), *Charges* (small `GridEditor`: description, currency, amount, tax, invoice ref; totals per currency from `charge_totals`/`chargeTotals`; `chargeIssues` per cell), *Checklist* (versions newest first with status chips; the latest pending one has "Review" → CUS-03), *Declarations* (summaries with status; "Record declaration" → CUS-04 prefilled; each opens its record).

**Data.** `useCustomsJob(shipmentId)`; save with `useSaveCustomsJob(shipmentId).mutate({ body: jobPutBody(edited), version: job.version })` — PUT replaces the job, so send what the panel shows. `version` 0 + `exists: false` before the first save (empty state `job.empty`).

**Interactions.** Inline edit, one Save for the panel (explicit, since PUT replaces). Broker picker limited to parties with the `customs_broker` role (422 `broker_role` maps to the field). Upload checklist (file drop or "Use a document we hold") → `useAddCustomsChecklist`. 412 → ConflictDialog.

**States.** No job · broker missing · checklist pending (warn) · returned (block) · approved · filed · cleared (ok). Closed shipment: read-only.

**AI twin.** With `document_reading` on: an emailed checklist attachment is offered as "Checklist from Shah & Co. (Suggested by AI)" to attach as the next version; with `follow_ups` on: "Ask the broker for the LEO status" drafts a message into Approvals. Off: the manual upload and composer.

**Global.** Wording follows the pack: "customs broker" generically, "CHA" only where the India pack says so (use `packTerm`/pack metadata, not a hard-coded "CHA"). Charges in any currency.

**Acceptance.** First save with `W/"0"` creates the job; totals per currency are exact (INR 14,200.00 + tax 1,451.00 on EXP-0418); a stale save shows the conflict dialog; a non-broker party is refused on the field.

## CUS-03 · Review broker checklist — Dialog

**Purpose.** Before the broker files, compare their draft (the checklist) with our invoice and packing data; approve it, or return it with field-level corrections.

**Layout.** Focus-style dialog (full screen on phone): left, the checklist PDF (document viewer from I); right, a comparison table (`compareChecklist`: field, our data, checklist, match/differs) for FOB value, currency, exchange rate, port code, IEC, GSTIN, LUT ARN, tariff codes, quantities, scheme codes, RoDTEP/drawback flags (the fields come from the declaration type's `fields`/`line_fields` + generic values, so other countries compare their own fields). Mismatches pre-ticked as corrections with an optional note each. Footer: "Approve checklist" / "Return with N corrections" (`checklist.return`), note to the broker.

**Data.** `useCustomsJob` (versions), `useDecideCustomsChecklist(shipmentId).mutate({ versionNo, body: { decision, corrections: correctionsFrom(rows, notes), note } })`. Only the latest pending version is decidable (`decisionRefusal`: `checklist_not_latest`, `checklist_decided` → banner).

**Interactions.** Keyboard: J/K row, Space toggles a correction, ⌘↵ approve. Returning opens the composer to the broker with the corrections listed (messages module; sending goes through its approval and undo window).

**AI twin.** `document_reading` on: the "Checklist" column is read by AI (`extract_document`/`get_extraction` on the uploaded document) with confidence and evidence boxes on the PDF ("Compared by AI"); low-confidence cells say "Check this". Off: the person types the checklist values (same table, editable "Checklist" column).

**Acceptance.** EXP-0412's pending v1 shows; FOB 47,000 vs 45,200 differs; return creates version status "returned" with the correction; uploading v2 supersedes nothing decided and v1 can no longer be decided.

## CUS-04 · Shipping bill (export declaration, India) — Dialog

**Purpose.** Record the shipping bill the broker filed: number, date, port, type, FOB in foreign currency and INR, rate, LUT/IGST, and per line the scheme flags (RoDTEP, drawback with serial number, licence).

**Layout.** Drawer (desktop, `w-drawer-lg`) / full-screen sheet (phone). `RecordForm` with `declarationFieldSpecs(type, { labels, locked: lockedFields(d) })`: section *Declaration* (Shipping bill number — hint "digits, usually 7"; Date; Port code — "6 characters, e.g. INNSA1"), *Values* (FOB value with currency, exchange rate, value in INR computed live with `baseValueOf`, editable), *Required by India* (the pack fields: shipping bill type, IGST status, LUT ARN, IGST paid, AD code, IEC, GSTIN — `data.*`), then a *Lines* `GridEditor` (description, tariff code, quantity, unit, value + the pack's line fields from `packFormFields(type, n)`: scheme code, RoDTEP, drawback, drawback serial no., licence type, licence number), notes. The pack's `notes` show as help at the top ("Your customs broker (CHA) files the shipping bill on ICEGATE…").

**Data.** `useDeclarationType("IN", "SHIPPING_BILL")`; new: `formFrom(null, prefillFromInvoice(type, invoice))` then `useCreateDeclaration().mutate(createBody(form, shipmentId))`; edit: `useUpdateDeclaration(id).mutate({ body: updateBody(d, form), version: d.version })`. Live validation: `validateDeclaration(type, inputFromForm(form, direction, type.base_currency))` (generic checks with the API's metadata); server issues from a 422 (`issuesFromError(err)`) land on their fields by path (`data.lut_arn`, `lines.2.data.drawback_serial_no`) with `issuesByField`. Warnings (e.g. `number_unusual`, `lines_total_mismatch`) show under the form after save and on the record.

**Interactions.** Save without number/date keeps a draft (`form.draftHint`); with both it is filed (status chip changes). After clearance the number and date are read-only (`form.lockedHint`). Cancel (before clearance, with a reason) from the more menu. "Record event" opens CUS-05.

**AI twin.** "Draft with AI" (plan §6.3) fills the form as ghost values from the approved checklist / the broker's filed copy (`document_reading`), field by field with evidence; nothing saves itself. `POST /ai/drafts` isn't in openapi.json yet: stage 2 uses the extraction endpoints on the checklist document and maps fields; mark any missing call `// MOCK:`.

**Global.** India-specific only because the India pack sends these fields; the same component renders CUS-06.

**Acceptance.** A filed SB with `igst_status=lut` and no LUT ARN shows "Exports under LUT need the LUT's ARN." on that field; value × rate mismatch beyond 1 INR is refused on *Value in INR*; drafts become filed when number + date are added; a cleared SB can't change its number.

## CUS-05 · LEO and EGM (declaration events) — Dialog

**Purpose.** Record what customs and the carrier did: India LEO (cleared), EGM with its number (exited), amendments; generic packs: release, exit, amendment; imports: out of charge.

**Layout.** Small dialog: Event (select from `availableEvents(d, type.events)` → only what still applies), Date, Reference (label from `ref_label`, required when `ref_required`), Note. Shows the current progress (filed → cleared → exited) above.

**Data.** `useAddDeclarationEvent(id).mutate({ kind, date, ref, note, effect })` (pass the kind's `effect` for the optimistic status). Guards before sending: `eventRefusal(d, kind, { date, ref }, today)` → `guards.*` copy.

**Interactions.** Clearance moves the shipment's regulatory track (the stream refreshes `["shipments"]`). Dates: not before the declaration, not more than a day ahead, exit not before clearance.

**AI twin.** `live_tracking`/`follow_ups`: an EGM number found in a carrier email is proposed as "EGM filed — Suggested by AI" with the email as evidence; accepting opens this dialog prefilled.

**Acceptance.** EXP-0409's SB offers LEO and Amendment but not EGM; after LEO it offers EGM (number required); recording EGM marks it completed and the RoDTEP/drawback facts read `egm_filed: true`.

## CUS-06 · Export declaration (other countries) — Dialog · P2

**Purpose.** The same record for any pack: US EEI (ITN), EU export declaration (MRN, exit), UAE declaration number, Mexico pedimento, Kenya export entry, Japan, Canada, global.

**Layout and data.** The CUS-04 component with the shipment's pack: `useDeclarationTypes({ country: shipment.origin_country, direction: "export" })`; type picker when the pack has several (EU: export declaration, exit summary). Labels from the type (`number_label`, `office_label`, `value_basis_label`); pack fields render when present (none today for US/EU: the generic header fields only). Base currency from the type (`USD` for the US, `EUR` for DE, `PLN` for Poland…). A declaration in the customs currency needs no rate (rate 1, base = value); a foreign one needs the rate (`rate_required`).

**Global.** No country names or formats in code: everything from `DeclarationTypeRead`. The register and shipment panel show the pack's type name.

**Acceptance.** USX-0007's EEI shows "Declaration number" X2026…, value in USD without a rate; EUX-0012's MRN draft in EUR; a USD value on the German declaration without a rate is refused on *Exchange rate*.

## CUS-07 · Bill of entry (import declaration) — Dialog · P1

**Purpose.** Imports: bill of entry (India) or the pack's import declaration, with duty breakdown, exemptions, licence debits and out-of-charge date.

**Layout and data.** CUS-04's component with `direction: "import"` types (`BILL_OF_ENTRY`: number, date, port code, assessable value (CIF), BE type, IEC; event "Out of charge" with OOC number). Duty breakdown, exemptions and licence debits are **not in the contract yet** (backend: P1 for CUS-07): show the section only when the type carries those fields; until then the header, lines and events work.

**Acceptance.** IMP-0031's BE shows OOC recorded with its number and status cleared; an export type isn't offered on an import shipment (`declaration_direction`).

---

## Global and pack notes (module-wide)

- Declarations are rendered from pack metadata through one renderer (`declarationFieldSpecs` → `RecordForm`/PackForm). Today the India pack carries rich fields; US/EU/others the generic header. A pack that adds fields needs no frontend change.
- Pack terms in copy: never write "shipping bill" outside data; use the type's `name` or `packTerm(country, "exportDeclaration")`.
- The customs currency (`base_currency`) is the declaration country's (INR, USD, EUR, PLN, AED…); amounts are exact decimal strings; `formatMoney` by ISO minor units (JPY 0, KWD 3).
- The register mixes countries and currencies; totals per currency.

## Gaps and notes for stage 2

- `PackForm` (F0 patterns) renders registrations and tax ids today; declarations use `RecordForm` with `declarationFieldSpecs` (structurally `FieldSpec`, marked `// F0-STANDIN` until the type is importable). `bool` → checkbox, `decimal` → decimal, `choice` → select.
- `DOMAIN_OF.customs_declaration` in `lib/api/core/keys.ts` (F0 core) is `"customs"`, but the operations' keys are under `"customs-declarations"`; this module registers its own stream rule, so no change is required, but F0 core may want to align it.
- The mock's shipments, parties and documents (`lib/api/customs/directory.ts`) use the shared id schemes (`sid("sh", n)`, `uid("party:<key>")`); once `lib/api/shipments` mock state lands, `shipmentFacts`/`onShipmentFactsChanged` should read and write it (`// SHIPMENTS-BRIDGE`).
- Duty breakdown for CUS-07 waits for the backend (P1).

## Stage 2: where each screen lives

| Screen | Route / mount | Component |
|---|---|---|
| CUS-01 | `/customs` (`?id=` redirects to the record; `?shipment=<id>` redirects to that shipment's broker job; `?new=1&shipment=<id>` starts a declaration) | `components/customs/declarations-register.tsx` |
| CUS-04 / CUS-06 / CUS-07 record | `/customs/[id]` | `components/customs/declaration-record.tsx` |
| CUS-04 / CUS-06 / CUS-07 editor (one pack-driven drawer) | from the register and the record | `components/customs/declaration-editor.tsx` (+ `ai-draft.ts` mock fixture for Draft with AI) |
| CUS-05 | dialog on the record (`?event=1` opens it) | `components/customs/event-dialog.tsx` |
| CUS-02 | `/customs/jobs/[shipmentId]` (the shipment page's Customs tab, SHP-03g, links here as "Open customs job") | `components/customs/customs-job.tsx` |
| CUS-03 | dialog on CUS-02 | `components/customs/checklist-review.tsx` (+ `lib/api/customs/reading.ts`) |

Pickers for records other modules own (shipments, parties by role, a shipment's documents, sales orders, our bank accounts) go through `lib/api/customs/lookup.ts`: the shared directory in mock mode, the owning module's list endpoints in http mode. Pack rules that span fields (LUT needs its ARN) are put on their field before saving, even when the field is empty; the server's 422 issues land the same way.

## Audit (stage 3)

- Every CUS id has its screen (table above); states checked in mock mode: loading skeletons, empty and no-match registers, not-found records, viewer read-only (no Record declaration, no Save broker job), AI off (checklist typed in, no Draft with AI).
- Responsive and theme pass at 390, 768, 1024, 1440, 1920 and 2560 in light and dark: no page overflow, no console errors. Fixes: the editor drawer's body padding, scheme flags on one line (two tags + "+N"), IGST values in words, Office hidden by default (column picker), documents-sent rows on phones, the broker picker's width, formatted charge totals, the breadcrumb ("Customs broker · EXP-0412").
- Charges default to the workspace's base currency (`useBaseCurrency`), not INR; currency choices come from `currencyChoices` (base, those in use, then common trade currencies).
- Mock checklist PDFs for the seeded checklists (`public/customs/checklist-EXP-0412.pdf`, `…EXP-0418.pdf`, synthetic) so the CUS-03 viewer shows the broker's checklist beside the comparison.
