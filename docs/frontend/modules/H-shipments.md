# H · Shipments — module spec (ship-core)

*Stage-2 build checklist for the shipments core: the list (SHP-01), new shipment (SHP-02), the shipment record with its header, four status tracks and every tab's layout (SHP-03, 03a–03m, 19), the dialogs SHP-04/05/15/16/17/18/21/22 and import shipments (SHP-23). Written 2 Dec 2026 against `openapi.json` (487 operations) and `FRONTEND_PLAN.md` §3.5, §5.2, §6.5, §6.10, §10.*

**Ownership.** `ship-core` (this spec) owns `app/(app)/shipments/**` except the booking and containers tabs, `components/shipments/**`, `lib/api/shipments/**` and `messages/en/shipments.json`. `ship-ops` builds SHP-03d Booking, SHP-03e Containers and packing, SHP-06–14 and SHP-20 in parallel (namespace `shipment-ops`); ship-core creates `app/(app)/shipments/[id]/booking/page.tsx` and `…/containers/page.tsx` as thin placeholders that ship-ops replaces, and owns the tab bar that links to them.

**Design sources.** Canvas boards `docs/design/Shipments.dc.html` (board 8: list, board, timeline, calendar, map) and `docs/design/ShipmentFile.dc.html` (board 2: header, AI summary, route card, phases, plan, documents rail). The canvas predates the four tracks (ADR 0071): where it shows a single stage chip, build the phase pill + TrackLanes instead (plan §3.5).

---

## 0. The data layer (built in stage 1)

Everything below is in `lib/api/shipments` and is tested (157 unit tests). Screens use the hooks only.

| File | What |
|---|---|
| `types.ts` | Aliases of the generated schema (`Schema<"ShipmentDetail">`…), request inputs with the API's defaults optional (`ShipmentCreateInput`, `MilestoneRecordInput`, `TaskCreateInput`, `FreightQuoteInput`…), and hand-written shapes for the P1 endpoints not in openapi.json (marked MOCK) |
| `api.ts` | `ShipmentsApi`: one method per operation, operationId in the comment |
| `http.ts` | The http adapter on the typed client (`api.get("/shipments/{shipment_id}", …)`); `request()` for the MOCK paths |
| `mock/` | `fixtures.ts` (21 synthetic shipments, 15 countries, exports and imports, tracks *derived* from facts), `state.ts` (the coordinator's rules: derive → risk → value → version → history → live event; `mutateShipment` for other mocks), `adapter.ts` (every method), `register.ts` (defineMockOp for every shipments-domain operation) |
| `client.ts` | `shipmentsApi`: picks http/mock per call (`getApiMode()`), always returns a promise |
| `keys.ts` | `shipmentsKeys` and the stream rules (`invoice.*`, `customs_declaration.*`, `document.*`, `freight_quote.*`… refresh the shipment) |
| `hooks.ts` | Queries, infinite lists, mutations (optimistic where noted) |
| `related.ts` | Thin reads of customs, invoices, realisation, incentives, documents by shipment + pure tab summaries (`moneyTab`, `marginInBase`, `complianceTab`, `customsStatus`, `documentsByOrigin`) and `relatedHref` links out |
| `logic/` | Pure: `tracks.ts` (port of the backend machines: `decide`, `derive`, `options`, `phaseOf`, `requirementLabel`), `risk.ts`, `decimal.ts`, `cargo.ts`, `freight.ts` (landed cost + recommendation), `milestones.ts`, `documents.ts` (deadlines), `planning.ts` (split/merge/duplicate/trips/share guards), `view.ts` (TrackLanes, cards, header VM, tab routing) |
| `legacy/` | The pre-contract layer today's screens still import; delete when stage 2 replaces `components/shipments/*` and `components/operations/operations-screen.tsx` moves to the new hooks |

**Writes and versions.** Writes to the shipment (update, transition, lines, milestones, requirements, split) send `If-Match`; hooks default it to the cached record's version (`shipmentEtag`), so a stale tab gets the 412 → ConflictDialog. Tasks and quotes carry their own version (`etagFor(task.version)`).

**Approvals.** `select_quote`, `request_booking`, `request_quotes` and a recovery option's messages create approvals; the UI says "Waiting in Approvals" and never "Sent". In mock mode `approveShipmentsMockApproval(id)` applies an approval (tests, demo).

**For ship-ops.** Their mock reads/writes bookings, containers, VGM and transport documents on the same record: `mutateShipment(id, { ifMatch, event: "shipment.booking_confirmed" }, (r) => { r.bookings.push(…) })` re-derives the tracks (a confirmed booking moves ops to Booked), bumps the version and emits the event. `shipmentMockRecord(id)` reads.

**MOCK endpoints (not in openapi.json).** `POST /shipments/{id}/split`, `POST /shipments/merge`, `POST /shipments/{id}/duplicate`, `GET/POST /shipments/{id}/trips`, `PATCH /shipments/{id}/trips/{trip_id}`, `GET /share-links?subject_type=&subject_id=`, `POST /share-links`, `DELETE /share-links/{id}`, `GET /shipments/{id}/costs`. All are in API_PLAN §7 (P1, "new") except costs (needed for SHP-03i "costed vs actual margin"; ask the backend).

**Foreign operations.** Tasks (`/tasks`), the communication log (`/messages`), view preferences (`/me/view-preferences/shipments`), `create_shipment_from_order`, customs, invoices, realisation, incentives and documents belong to other modules. The mock answers from these fixtures until the owning module registers its mock (`hasMockOp`), then defers to it.

---

## 1. Shared building blocks for this module

| Block | Where | Notes |
|---|---|---|
| **TrackLanes** | `components/shipments/track-lanes.tsx` | Plan §3.5. Phase pill leads (`phasePill`), then four labelled lanes Ops · Documents · Money · Regulatory with step pips (`trackLanes(tracks, { realisationRequired, onHold })` → `{label, state_label, pips[{pip: done|current|todo|skipped}], progress, tone}`). Sizes: `row` (one line, 4 mini bars, used in list rows and board cards), `header` (labelled lanes with pips and "since" on hover), `phone` (stacked). Each lane is a button opening SHP-16 pre-filtered to that track. `not_applicable` regulatory shows "Not applicable" with skipped pips. Colour = meaning: ok when complete, warn when on hold, neutral otherwise; the risk colour is on the risk chip, not the lanes. Accessible name: "Operations: Sailed, step 5 of 7". |
| **RiskChip** | `components/shipments/risk-chip.tsx` | `RISK_TONE`; the lead reason (`risk_reasons[0].message`) as text; popover lists all reasons with severity. |
| **RouteCard** | `components/shipments/route-card.tsx` | POL → POD with names (`summary.pol_name`), vessel/voyage, ETD/ETA in the port's zone and the viewer's (`formatInZones`), voyage progress (`voyageProgress`) and "36 h late" from `tracking.delay_hours`. |
| **DeadlineList** | `components/shipments/deadline-list.tsx` | `summary.next_deadlines` (cut-offs, sailings, document due, invoice due, realisation due, task due), countdown tone (`countdownTone`), overdue first. |
| **RequirementChips** | `components/shipments/requirement-chips.tsx` | Renders `missing[]` codes from a refused move or `transitions[].missing` with `parseRequirement`: `document:CI` → link to the Documents tab row, `milestone:SAILED` → opens SHP-15 with that code, `track:regulatory:cleared` → opens SHP-16 on that track, `cargo_lines` → Cargo tab, `confirmed_booking` → Booking tab. Text from `missing_labels`. |

---

## 2. Screens

Each screen: purpose · layout · data · interactions · states · roles · AI twin · global/pack · acceptance. "States" always includes loading (skeleton matching the layout), error (retry), empty, permission-hidden, cost-hidden, conflict (412), AI off and offline unless marked n/a.

### SHP-01 Shipments (page, `/shipments`)

**Purpose.** Every active shipment at a glance; find what needs action today.

**Layout.** PageHeader: title "Shipments", count line ("38 active · 6 need attention · 4 at sea" from the phase/risk groups), actions **New shipment** (primary, SHP-02), **Import** (P-module import wizard, kind `shipments`), Export (W pattern). Below: saved-view tabs (All active, Needs attention = `risk: [blocking, watch]`, At sea = `phase: [in_transit]`, Imports = `trade_direction: import`, Mine = owner = me, plus saved views), FilterBar (phase, each track, risk, customer, cargo category, direction, text), layout switch **List · Board · Timeline · Calendar · Map**, Group by (Phase · Operations · Documents · Money · Regulatory · Risk · Customer · None), Show empty groups. Right rail on ≥ 1280: selected shipment preview (header + deadlines).

- **List**: DataTable grouped (group header: label, count, per-currency totals from `groups[].totals`). Columns: ref (mono chip), customer (party chip with flag), route, TrackLanes (row), risk chip + lead reason, ETD/ETA (relative + absolute on hover), value (money, hidden for roles without finance:read → "Hidden for your role"), owner avatar. Bulk: assign owner, export. Phone: cards (`toCard`).
- **Board**: columns = groups of the chosen grouping; cards with ref, customer, route, lanes (row), risk. Drag between columns only when grouping by one track (or phase → no drag: phase is computed); a drop calls `useTransitionShipment` with that track's target and shows RequirementChips when refused (409) — the card snaps back (optimistic rollback).
- **Timeline**: Gantt from `useShipmentsGantt(from, to)` (window ≤ 180 days; default −16/+45 days): bar per shipment from `start` to `end`, ETD/ETA marks, cut-off ticks (`cutoffs`, done ones muted), today line, risk colour on the left edge.
- **Calendar**: week grid from `useShipmentsCalendar(week)` ("2026-W49"; `isoWeekOf`), items by kind (cut-off with its kind, sails, arrives, task due), in the workspace's zone (`timezone`); ‹ › weeks; phone: day list.
- **Map**: `useShipmentsMap()` lanes POL→POD with shipment counts, vessel dots from `vessel_position`, latest event label; `unplaced_count` note ("2 shipments without known ports"). Uses the F0-ui world map.

**Data.** `list_shipments` GET /shipments (`phase[] ops[] documents[] money[] regulatory[] risk[] customer cargo trade_direction q group_by show_empty cursor limit`) via `useShipmentList` (List, infinite) and `useShipmentBoard` (grouped); `shipments_gantt` GET /shipments/timeline; `shipments_calendar` GET /shipments/calendar; `shipments_map` GET /shipments/map; `get_view_preference` / `put_view_preference` / `reset_view_preference` (/me/view-preferences/shipments) via `useShipmentViewPreference`, `useSaveShipmentViewPreference` (optimistic), `useResetShipmentViewPreference`; team default `get_team_view_preference` / `put_team_view_preference` (admins, Settings). URL holds layout, grouping and filters (shareable); the preference is the default when the URL has none.

**Interactions.** Keyboard: J/K rows, Enter opens, `N` new shipment, `/` search, `1–5` layouts. Live: `shipment.*` events pulse the row (`useStreamEvent`). Click a lane → SHP-16 for that track.

**States.** Empty workspace: "No shipments yet" + New shipment + Import. Empty filter: "Nothing matches" + clear filters. Closed/cancelled hidden unless the phase filter includes them.

**Roles.** Everyone with `trade:read` sees the list; New/Import/drag need `trade:write`; values need `finance:read` (`canSeeCosts`/`money.visible`).

**AI twin.** Purser prompt chips on the page ("What could miss the vessel this week?"). No AI-only surface.

**Global.** Ports as UN/LOCODE with names; dates in the viewer's zone, cut-offs in the port's; money per currency, never summed across currencies; RTL mirrors the Gantt.

**Acceptance.** Switch all five layouts and every grouping; filters persist in the URL and the preference; board drag to a blocked state shows the missing requirements and snaps back; 390 px shows cards with lanes; dark/compact/ar-XB render.

### SHP-02 New shipment (dialog)

**Purpose.** Start a shipment from sales order(s) (default) or blank; export or import.

**Layout.** Dialog (sheet on phone) with a segmented **From sales order · Blank**. From order: SO picker (confirmed / partly shipped only), copy lines toggle, mode, POL/POD, ETD/ETA, owner. Blank: direction (Export/Import), customer (supplier for imports), destination/origin country, Incoterm + place, payment method + days, mode (sea/air/road/rail/multimodal), FCL/LCL, POL/POD (port picker), ETD/ETA, owner. Freight terms and insurance responsibility are shown as defaults from the Incoterm (`defaultFreightTerms`, `defaultInsurance`) and editable.

**Data.** `create_shipment_from_order` POST /orders/sales-orders/{sales_order_id}/shipments (`useCreateShipmentFromOrder`), `create_shipment` POST /shipments (`useCreateShipment`, Idempotency-Key kept until success). On success navigate to `/shipments/{id}`.

**States.** 422 field errors on the fields (port unknown → "We don't know the port XXXXX…"); SO not shippable → the server's message; AI off n/a.

**Roles.** `trade:write`.

**AI twin.** "Draft with AI" (`POST /ai/drafts`, plan §6.3) fills the blank form from an email/PO the person picks; ghost values, accept per field.

**Global.** Country, port and Incoterm pickers from `lib/api/reference`; no India default for the customer; origin defaults to the workspace's country only for exports.

**Acceptance.** Create from an SO and blank (export and import); double-click creates once; field errors land on fields.

### SHP-03 Shipment file (page, `/shipments/[id]`) — header, tracks, tabs

**Purpose.** One place to run a shipment end to end.

**Layout.** Record page (plan §5.2).
- **Header**: breadcrumb Shipments / ref; ref chip (copy), direction badge (Import for SHP-23), customer party chip, DG badge when any line is DG ("DG · Class 3 · UN 1173"), **phase pill + TrackLanes (header size)**, risk chip with reasons, key facts row (route + vessel, ETD/ETA, value [finance only], owner, rollovers "Rolled 1×"), primary action = the next allowed forward move (`headerVM(...).nextMove`, e.g. "Mark cargo ready"), secondary: Change status (SHP-16), Share (SHP-21), more menu: Duplicate (SHP-22), Split / Merge (SHP-17), Print, Copy link, Put on hold / Resume / Cancel.
- **AI summary card** (canvas): one-paragraph status from AI with one suggested action (approve chaser…); hidden when AI is off.
- **Tabs** (URL-addressable, counts from `tabCounts`): Plan (index) · Parties and terms · Cargo `n` · Booking · Containers `n` · Documents `approved/required` · Customs · Tracking · Freight (SHP-19) · Money · Realisation and incentives (exports) · Tasks `n` · Messages · History. `tabsFor(direction)` hides Realisation for imports. Booking and Containers are ship-ops' pages.
- **Right rail** (≥ 1280, collapsible): next deadlines, AI activity on this record, related records (SO, LC, invoices, declarations), comments.

**Data.** `get_shipment` (`useShipment`), `shipment_summary` (`useShipmentSummary`), live via `shipment.*` events. `transitions` in the detail drive the primary action and SHP-16.

**States.** 404 → "This shipment doesn't exist or was removed"; closed/cancelled → read-only banner (reason), actions hidden; on hold → warn banner with reason + Resume; 412 → ConflictDialog; offline → read-only.

**Roles.** `trade:read` to view; actions `trade:write`; money facts `finance:read`.

**Acceptance.** Header shows four lanes matching the API; primary action moves a track; deep links to every tab work; phone header collapses to ref + phase + lanes (phone size).

### SHP-03a Plan (tab, index)

**Purpose.** What happens next and what could go wrong.

**Layout.** Two columns ≥ 1024: left — cut-off clocks (`detail.cutoffs`: SI/VGM/DG/Gate-in/Documents, each with the place's time and the viewer's, countdown tone; done ones ticked), next steps (allowed forward moves with RequirementChips for the blocked ones), risk reasons with their fixes; right — required documents progress (`summary.documents.percent_complete`, outstanding mandatory, "blocks customs" ones first) and DeadlineList. Phone: one column, clocks first.

**Data.** `shipment_summary` (next_deadlines, documents, money, regulatory), `get_shipment` (cutoffs, transitions, risk_reasons), `shipment_requirements` for the progress list.

**Acceptance.** A passed cut-off shows block tone and "passed"; ticking SI submitted (SHP-15) clears it.

### SHP-03b Parties and terms (tab, `/shipments/[id]/parties`)

**Purpose.** Who is involved and on what terms.

**Layout.** Two cards: **Parties** — shipper (us for exports / supplier for imports), consignee (party or free text `consignee_text`), notify (party or text), forwarder, customs broker (CHA label from the pack: "Customs broker" by default, `packTerm(country, "customsBroker")` if present), carrier (from the booking, read-only); **Terms** — Incoterm + place, freight terms (prepaid/collect), insurance responsibility (seller/buyer), payment method + days, LC link (`lc_id`), mode, FCL/LCL, packing material, places of receipt/delivery, notes. Edit opens SHP-04.

**Data.** `get_shipment` fields; party names via the parties module (`useParty`), links out to `/parties/{id}`.

**Acceptance.** Changing the Incoterm in SHP-04 updates the defaulted freight/insurance terms; the required documents refresh (INS appears for CIF).

### SHP-03c Cargo (tab, `/shipments/[id]/cargo`)

**Purpose.** What is shipped.

**Layout.** Grid (F0 GridEditor, read mode with row actions; phone cards): line no, description, product link, HS code, origin, quantity + unit, packages + type, net/gross weight, volume, value (finance), marks. Footer totals from `cargoTotals(lines)`: lines, packages, net/gross kg, m³ (with conversions on hover), quantity per unit, value per currency; `unconverted` lines flagged. Add line / edit → SHP-05; remove with confirm.

**Data.** `list_lines` (`useShipmentLines`), `add_line` / `update_line` (optimistic) / `remove_line` (optimistic) with the shipment's If-Match. 409 `currency_mismatch` → "All cargo lines on a shipment must use the same currency (USD)"; 409 `line_has_contents` → "Packed in container OMLU…; remove it from the container first" with a link to Containers.

**Acceptance.** Add/edit/remove a line updates totals and the header value; mixed currency refused with the message; packed line can't be removed.

### SHP-03f Documents (tab, `/shipments/[id]/documents`)

**Purpose.** The required checklist and the documents themselves.

**Layout.** Checklist grouped by checkpoint (`groupByStage`): name, provider (us/supplier/carrier/authority…), owner, due (countdown, overdue flag), status chip (`REQUIRED_DOC_STATUS_LABELS`), sources ("Letter of credit 46A", "Incoterm CIF") on hover, blocks-customs marker; row actions: Generate (link to the document module's generator), Upload received, Open, Waive (reason dialog; `validateWaiveReason`) / Withdraw waiver. Header: rules source + computed time, **Refresh** (rule packs re-run), **Run check** (DOC-09 check-run). Second section: generated vs received documents (`documentsByOrigin`) with version, status, links to `/documents/{id}`. Findings from the last check (`list_discrepancies?shipment`) with accept/dismiss/request correction belong to DOC-09 — link out.

**Data.** `shipment_requirements`, `refresh_shipment_requirements`, `waive_shipment_requirement` (optimistic), `unwaive_shipment_requirement`; related `list_documents?shipment_id` (`useShipmentDocuments`); `create_shipment_check_run` (documents module hook).

**AI twin.** Document check by AI (DOC-13 `ai_check_shipment`) when `document_check` is on; manual check-run otherwise.

**Global.** Document names and requirements come from the rule packs (pack + buyer rules); the shipping bill / EEI / MRN names via `packTerm`.

**Acceptance.** Waive needs a reason and moves the documents track when the last mandatory one settles; withdrawing restores the prior status.

### SHP-03g Customs (tab, `/shipments/[id]/customs`)

**Purpose.** Where clearance stands, without leaving the shipment.

**Layout.** Summary card (`customsStatus`): latest declaration type (pack label: "Shipping bill" / "EEI" / "Export declaration (MRN)"), number, date, status, cleared/exit dates; broker job card (`useShipmentCustomsJob`: broker, job ref, checklist versions with status, charges totals); list of declarations with links to `/customs/{id}`; actions link out: "Open customs job" (CUS-02), "New declaration" (CUS-04). Empty: "No customs job yet" + Open customs job.

**Data.** Related `list_customs_declarations?shipment_id` and `get_customs_job` (read only here).

**Acceptance.** A cleared declaration shows and the regulatory lane reads Cleared; links open the customs module.

### SHP-03h Tracking (tab, `/shipments/[id]/tracking`)

**Purpose.** Planned vs actual, ETA changes, and recovery when the schedule breaks.

**Layout.** Milestone timeline (`sortMilestones`, `milestoneState`: done / late / due / planned / unplanned), each with planned and actual times in the place's zone, location, source badge (carrier, email, AI, manual), revisions on expand (`etaHistory`); "Add milestone / revised ETA" → SHP-15. Carrier events (`tracking.events`, ACT/EST), vessel position mini-map, free time (demurrage days left, `free_time_ends`), subscriptions (status label, ref; Start tracking / Stop). **Exception planner panel** (plan §6.10): open exceptions with wording, summary, and options as cards — title, detail, buyer impact label, delay days, new ETA, cost (money) and cost note, messages it will draft (recipient + subject), tasks it will create; **Choose this option** → `choose_option` (messages go to Approvals, tasks created; card shows "Messages waiting in Approvals"). "Plan recovery" → `plan_exception` with kind (rolled container, missed cut-off, transhipment delay, ETA slip).

**Data.** `list_milestones`, `record_milestone`, `update_milestone`, `remove_milestone`; `get_tracking`; `list_subscriptions`, `subscribe`, `unsubscribe`; `list_exceptions`, `get_exception`, `plan_exception`, `choose_option`.

**AI twin / off.** Planner and subscriptions need `live_tracking` (`useAiFeature("live_tracking")`); off → the planner card shows the manual path ("Add a revised ETA and tell the buyer") and SHP-15; 409 `ai_feature_disabled` handled.

**Acceptance.** Recording an ETA revision keeps the previous time and the delay shows; choosing an option creates tasks and approvals; AI off hides plan/choose.

### SHP-03i Money (tab, `/shipments/[id]/money`)

**Purpose.** What was invoiced and received for this shipment, and what it cost.

**Layout.** Cards: invoiced / received / outstanding per currency (`moneyTab`), overdue invoices list; invoices table (ref, kind, issue/due, total, settled, outstanding, status) with links to `/invoices/{id}`; costs table (category, description, party, costed, actual, difference) and margin in the base currency (costed and actual, `marginInBase`, null → "Needs an exchange rate"). Whole tab "Hidden for your role" without `finance:read` (`money.visible`, `costs.visible`).

**Data.** Related `list_invoices?shipment_id` (`useShipmentInvoices`); MOCK `GET /shipments/{id}/costs` (`useShipmentCosts`); summary `money`.

**Acceptance.** Finance sees totals and margin; operations sees "Hidden for your role" with the lock icon.

### SHP-03j Realisation and incentives (tab, `/shipments/[id]/compliance`)

**Purpose.** Post-shipment obligations of the pack (India: realisation of proceeds within the period, e-BRC, RoDTEP, drawback, IGST refund).

**Layout.** Realisation card (`complianceTab`): open/complete, next deadline (block tone if passed), each realisation with stages (FIRA/IRM, e-BRC) and links to `/realisation/{id}`; incentives card: claims by programme with status, expected/received amounts (finance), blockers (e.g. "Amend the shipping bill") with links to `/incentives/{id}`.

**Global.** Tab only exists where the pack has post-shipment obligations (`useCountryPack(home).realisation`/programmes); labels and stage names from pack metadata — nothing India-specific hard-coded. Hidden for imports.

**Acceptance.** EXP-0396 shows "Waiting for the e-BRC" and an open RoDTEP claim; closing the shipment is refused until they're settled (SHP-16 lists them).

### SHP-03k Tasks (tab, `/shipments/[id]/tasks`)

**Purpose.** The work on this shipment.

**Layout.** F0 tasks pattern (W): open first, then done; each with title, assignee, due (countdown), priority, source badge (AI, timer, tracking), checklist progress; quick add (title + due + assignee); tick to complete (optimistic); "Apply playbook" (tasks module) when available.

**Data.** `list_tasks?subject_type=shipment&subject_id=` (`useShipmentTasks`, infinite), `create_task` (`useCreateShipmentTask`), `update_task` (`useUpdateShipmentTask`, optimistic, If-Match = task version); checklist items via the tasks module.

**Acceptance.** Add, tick, untick; overdue tasks raise the risk to Watch; another person's edit → 412 dialog.

### SHP-03l Messages (tab, `/shipments/[id]/messages`)

**Purpose.** Everything said about the shipment.

**Layout.** Communication log (newest first): channel icon, direction, from, subject/preview, attachments, status (Sent/Failed/Scheduled), thread link to Inbox; Compose (messages module composer; sends via Approvals per policy).

**Data.** `list_communication_log` GET /messages?subject_type=shipment&subject_id= (`useShipmentMessages`).

**Acceptance.** Log loads more on scroll; compose opens the shared composer pre-addressed to the buyer.

### SHP-03m History (tab, `/shipments/[id]/history`)

**Purpose.** Who changed what, and every status change with its reason or evidence.

**Layout.** Two views: **Status** — track changes (`useShipmentTrackChanges`, filter by track): from → to labels, source ("Changed by a person" + reason / "Updated from recorded facts" + evidence chips: `milestone:SAILED`, `confirmed_booking`, `invoice`…), actor, time; **Audit** — the shared W-06 history component for field changes. Also the activity timeline (`useShipmentTimeline`).

**Data.** `list_track_changes`, `shipment_timeline`, audit via the patterns module.

**Acceptance.** A manual hold shows with its reason; a derived move shows its evidence.

### SHP-19 Freight quotes (tab, `/shipments/[id]/freight`)

**Purpose.** Get, compare and choose forwarder quotes.

**Layout.** Header: lane (POL→POD), equipment, container count; **Request quotes** (forwarders picker; each RFQ waits in Approvals; skipped providers listed with reasons). Comparison table (`useCompareQuotes`): provider, carrier, landed cost (by side on expand), transit days, free days at destination and their value, adjusted cost, valid until (days left), tags (Best value, Cheapest, Fastest, Most free days), excluded quotes greyed with the reason; recommendation sentence. Row actions per `quoteActions`: Enter / Edit quote (manual twin, `FreightQuoteInput` grid of charges), Confirm figures (AI-read, needs review), **Choose** (→ Approvals), **Ask for booking** (after the choice is approved → Approvals). Assumed per diem input for the comparison.

**Data.** `list_quotes?shipment_id`, `get_quote`, `create_quote`, `replace_quote`, `confirm_quote`, `select_quote`, `request_booking`, `request_quotes`, `compare_quotes`, `parse_reply`.

**AI twin.** "Read reply with AI" on a requested quote with a linked inbox message (`parse_reply`, feature `freight_quotes`): fills charges with evidence, `needs_review` until a person confirms; off → manual entry only.

**Global.** Currencies per charge; a quote in mixed currencies has no single landed cost (no FX assumed).

**Acceptance.** Compare recommends the right quote; choosing creates an approval and the quote shows "Waiting in Approvals"; expired and unchecked quotes can't be chosen.

### SHP-04 Edit parties and terms (dialog)

Fields of SHP-03b; party pickers by role (forwarder, customs broker, notify), free-text fallbacks for consignee/notify, Incoterm with defaults for freight terms and insurance (`defaultFreightTerms`/`defaultInsurance`, user can override). `update_shipment` with If-Match (`useUpdateShipment`, optimistic); 412 → ConflictDialog (DiffView "Keep mine / Take theirs"). AI twin: "Draft with AI" from the buyer's PO/LC (notify and consignee wording). Acceptance: save, conflict, cancel restores.

### SHP-05 Cargo line (dialog)

Product picker (fills description, HS, unit, packing), quantity + unit, packages + type, net/gross/volume with unit pickers (conversion hint), value + currency (currency locked to the shipment's once set), origin, marks. Client validation `validateLine` (same codes as the server); `add_line` / `update_line`. AI twin: suggest HS code from description (products module HS lookup). Acceptance: net > gross flagged; second currency refused before submit.

### SHP-15 Milestone (dialog)

Milestone code (choices by direction, `milestoneChoices`), planned and/or actual time with the place's zone, location, note/remark (kept with the revision), source (manual). `validateMilestone` (actual not in the future). `record_milestone` (recording an existing code revises it) / `update_milestone` / `remove_milestone`. Acceptance: a SAILED actual on a cleared export moves Operations to Sailed (derived) and the header updates live.

### SHP-16 Change status (dialog)

Track selector (Operations, Documents, Money, Regulatory, Shipment), current state, target states from `detail.transitions` for that track: allowed ones selectable; blocked ones show RequirementChips (`missing_labels`) with links to fix; backward moves, not applicable, hold and cancel require a reason (`needs_reason`); close lists open obligations. `transition_shipment` (optimistic via `useTransitionShipment`; 409 → message + missing). Acceptance: hold needs a reason, resume works, close refused with obligations listed, backward move refused while facts prove the later state ("the recorded facts corrected first").

### SHP-17 Split or merge (dialog, P1)

**Split**: per line, quantity (and packages) to move (`splitLine` preview of weights/value), reason; `validateSplit` (not after gate-in, not packed lines, not everything). MOCK `POST /shipments/{id}/split` → navigate to the new shipment. **Merge**: pick shipments of the same customer, route, Incoterm, direction and currency (`validateMerge` explains differences), reason; MOCK `POST /shipments/merge`; merged ones are cancelled with "Merged into …". Roles `trade:write`.

### SHP-18 Inland trip (dialog, P1)

Leg (pre-/on-carriage), transporter (party or name), vehicle no., driver, consignment note no. (pack label: LR in India, CMR in Europe), transport permit no. + validity when the pack has one (India: e-way bill, required before dispatch: `validateTrip({ permitRequired })`), containers, from/to, planned departure; status flow planned → dispatched → in transit → delivered (`canMoveTrip`). MOCK `GET/POST /shipments/{id}/trips`, `PATCH …/{trip_id}`. Shown as a section on the Containers tab (ship-ops) or Plan; ship-core owns the dialog and hooks (`useShipmentTrips`, `useCreateTrip`, `useUpdateTrip`).

### SHP-21 Share link (dialog, P1)

Scope (whole shipment: tracks, milestones, documents list / document set: pick documents), show amounts (finance only), expiry (default 14 days, max 90: `validateShareLink`), label; existing links with views, expiry, Revoke. Creating a link sends nothing; copying is the person's act. MOCK `POST /share-links`, `DELETE /share-links/{id}`, list `GET /share-links?subject_type=shipment&subject_id=`. The public page is POR-01 (portals module).

### SHP-22 Duplicate shipment (dialog, P1)

Checkboxes: parties, route, lines; new ETD. `duplicateBody` shows what is copied (not dates, LC, sales order, bookings). MOCK `POST /shipments/{id}/duplicate` → navigate.

### SHP-23 Import shipment (page variant, `/shipments/[id]`)

The same record for `trade_direction: import`: header shows the supplier as the party, "Import" badge, origin → Meridian; tabs: Plan, Parties and terms (shipper = supplier, consignee = us), Cargo, Booking (often by the supplier's forwarder), Documents (supplier invoice, packing list, BL, CoO, bill of entry: pack-driven), Customs (bill of entry / import declaration via the pack), Tracking, Money (payables: shows "Recorded by hand until purchasing payables land" — the money track is moved by a person, ADR 0071), Tasks, Messages, History; no Realisation tab. Landed cost card on Money: freight + duties + charges per unit (costs endpoint, MOCK). List: saved view "Imports" (`trade_direction=import`). New shipment dialog has Direction = Import. Acceptance: IMP-0052 and IMP-0049 render with import tabs; delivery is refused until import clearance.

---

## 3. Strings (namespace `shipments`)

Keys to add in stage 2 (English in `messages/en/shipments.json`): `list.*` (title, counts with ICU plurals, views, layouts, groupings, empty states), `tracks.*` (track names, state labels — mirror `TRACK_STATE_LABELS`; phases `PHASE_LABELS`), `risk.*`, `header.*`, `tabs.*`, `plan.*`, `parties.*`, `cargo.*` (columns, totals, errors by `LineIssueCode`), `documents.*`, `customs.*`, `tracking.*` (milestone labels by code, exception kinds, option buyer impact), `money.*`, `compliance.*`, `tasks.*`, `messages.*`, `history.*` (sources, evidence codes), `freight.*` (tags, exclusions), `dialogs.*` per SHP id. The mock's English copy is the backend's; screens prefer server text where it is written for people (`missing_labels`, `risk_reasons[].message`, `status_label`) and the catalogue for everything else.

## 4. Tests (stage 2)

- Unit (done in stage 1): `lib/api/shipments/__tests__/*` — tracks (21), logic, freight, mock adapter end to end, hooks (optimistic + rollback + If-Match), http paths, related summaries.
- Component: TrackLanes (pips, a11y names, RTL), RequirementChips (code → link), SHP-16 (reason rules), SHP-05 (validation), freight comparison table.
- e2e `tests/e2e/shipments.spec.ts` (port 3206): list layouts + filters; open EXP-0418, check lanes; move EXP-0431 on hold and resume; add a cargo line; record an ETA revision; choose a recovery option on EXP-0391; compare and choose a quote on EXP-0415 (approval appears); waive a document; phone 390 px card list and header; dark + compact + ar-XB; viewer role sees no actions; finance-hidden money for operations; AI off hides the planner; axe.

---

## 5. Built (stage 2)

| Screen | Where |
|---|---|
| SHP-01 Shipments | `app/(app)/shipments/page.tsx` → `components/shipments/list/shipments-screen.tsx` (ListPage + DataTable), `list/views.tsx` (Board, Timeline, Calendar, Map, card), `list/groups.ts`, `list/preview-rail.tsx` (≥ 1860 px: preview of the hovered or focused row, else the most urgent; driven by DataTable `onRowActive`) |
| SHP-02 New shipment | `components/shipments/new-shipment-dialog.tsx` (`/shipments?new=1`, `N`) |
| SHP-03 Shipment file / SHP-23 Import shipment | `app/(app)/shipments/[id]/layout.tsx` → `components/shipments/record/shipment-record.tsx` (header, phase + TrackLanes, risk, facts, routed tab bar, rail, banners), `record/context.tsx` (`useShipmentRecord()` for every tab, ship-ops' too) |
| SHP-03a Plan | `[id]/page.tsx` → `tabs/plan-tab.tsx` (status digest, route card, cut-off clocks, next steps, inland trips, documents progress, deadlines) |
| SHP-03b Parties and terms | `[id]/parties` → `tabs/parties-tab.tsx` |
| SHP-03c Cargo | `[id]/cargo` → `tabs/cargo-tab.tsx` |
| SHP-03d Booking, SHP-03e Containers | `[id]/booking`, `[id]/containers` → `tabs/placeholder.tsx` until ship-ops replaces the pages |
| SHP-03f Documents | `[id]/documents` → `tabs/documents-tab.tsx` (waive dialog inside) |
| SHP-03g Customs | `[id]/customs` → `tabs/customs-tab.tsx` |
| SHP-03h Tracking + exception planner | `[id]/tracking` → `tabs/tracking-tab.tsx` |
| SHP-03i Money | `[id]/money` → `tabs/money-tab.tsx` |
| SHP-03j Realisation and incentives | `[id]/compliance` → `tabs/compliance-tab.tsx` |
| SHP-03k Tasks | `[id]/tasks` → `tabs/tasks-tab.tsx` |
| SHP-03l Messages | `[id]/messages` → `tabs/messages-tab.tsx` |
| SHP-03m History | `[id]/history` → `tabs/history-tab.tsx` |
| SHP-19 Freight quotes | `[id]/freight` → `tabs/freight-tab.tsx` (request dialog, quote drawer = manual twin) |
| SHP-04 Edit parties and terms | `dialogs/terms-dialog.tsx` (W-05 conflict via `useRecordWrite`) |
| SHP-05 Cargo line | `dialogs/line-dialog.tsx` |
| SHP-15 Milestone | `dialogs/milestone-dialog.tsx` |
| SHP-16 Change status | `dialogs/status-dialog.tsx` |
| SHP-17 Split or merge | `dialogs/split-merge-dialog.tsx` |
| SHP-18 Inland trip | `dialogs/trip-dialog.tsx` (listed on Plan) |
| SHP-21 Share link | `dialogs/share-dialog.tsx` |
| SHP-22 Duplicate | `dialogs/duplicate-dialog.tsx` |

Shared parts: `parts/track-lanes.tsx` (TrackLanes row/header/phone, PhasePill), `parts/risk-chip.tsx`, `parts/route-card.tsx`, `parts/deadline-list.tsx`, `parts/requirement-chips.tsx`; strings in `messages/en/shipments.json` via `components/shipments/i18n.ts`.

**Routes.** `/shipments/[id]` takes the reference (`EXP-0418`, what people share) or the id (subject links, then replaced by the reference). References resolve with `GET /lookup?ref=` (`useShipmentKey`). Tabs are routes; ship-ops' pages render inside the same frame and read `useShipmentRecord()`.

**Data additions in stage 2.** `resolveRef` (lookup_record), `runCheck` (create_shipment_check_run, mock defers to documents), `useShipmentWriter` (W-05), `useTransitionAnyShipment` and `useUpdateAnyShipment` (board drag, bulk owner), `useShipmentPeople`, `logic/zones.ts` (port time zones; PortRead has none), `logic/terms.ts` (Incoterm defaults, inland paperwork by country), MOCK costs `value_fx_rate`.

**Completion audit (2 Dec).** Added the SHP-01 preview rail (shown from 1860 px, where the full table still fits beside it) and the live pulse beside a row's reference on `shipment.*` events; list columns fit 1440 with Value visible. Fixed: every dialog and drawer body was unpadded (forms now `px-5 py-4`); party names on a shipment opened first (the shipments client imports the parties adapter so `get_party` resolves); freight and option-card phone overflow; cut-offs count as met once the cargo is on board; the Tasks badge follows the task list; Change status tucks refused earlier steps behind "Show earlier steps"; the shipment message log survives the parties stand-in for `list_communication_log`.

**Not done / follow-ups.** `components/operations/operations-screen.tsx` (home module) still uses `lib/api/shipments/legacy` with `components/shipments/{list-view,time-views,bits}.tsx`, which stay until that screen moves.
