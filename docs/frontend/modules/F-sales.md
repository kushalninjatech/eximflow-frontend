# F — Sales (33 screens)

*2 Dec 2026. Build checklist for the Sales module (plan §10, group F). Screens: SAL-01, ENQ-01…06, QUO-01…09, SO-01, SO-02, SO-02a…g, SO-03…08, PI-01, PI-02. Read with [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §5.3, §5.6, §5.7, §6.3, §6.10 and `docs/frontend-patterns.md` (once F0 lands).*

Stage 1 (done): the data layer, business logic and tests below. Stage 2 (done): every screen, built on the F0 kit (shell, list/record patterns, DataTable, Board, GridEditor, history/files/comments, DraftReviewDialog, DocumentPaper) and these hooks.

### Where each screen lives (stage 2)

| Screen | Component | Route |
|---|---|---|
| SAL-01 | `components/sales/pipeline/pipeline-screen.tsx` | `app/(app)/sales/page.tsx`; `app/(app)/orders/page.tsx` → 308 to `/sales` |
| ENQ-01 · ENQ-02 | `components/sales/enquiries/enquiries-screen.tsx` · `new-enquiry-dialog.tsx` | `/sales/enquiries` (`?new=1` opens ENQ-02) |
| ENQ-03 · 04 · 05 · 06 | `enquiries/enquiry-screen.tsx` · `reason-dialog.tsx` · `enquiries/follow-up-dialog.tsx` · `enquiries/analysis-panel.tsx` | `/sales/enquiries/[id]` |
| QUO-01 | `quotations/quotations-screen.tsx` (+ `new-quotation-dialog.tsx`) | `/sales/quotations` |
| QUO-02 | `quotations/quotation-screen.tsx` + `quote-editor.tsx` (GridEditor, live totals, autosave) + `send-dialog.tsx` | `/sales/quotations/[id]` (`?send=1` opens the send flow) |
| QUO-03 | `quotations/cost-sheet.tsx` | tab `?tab=costing`; `/sales/quotations/[id]/costing` redirects there |
| QUO-04 | `quotations/quotation-preview.tsx` + `document-preview.tsx` | `app/(focus)/sales/quotations/[id]/preview` |
| QUO-05 · 06 · 07 · 08 | `quotations/quote-dialogs.tsx` (Revise, CompareDrawer, MarginDialog, ResponseDialog) | dialogs on QUO-02 |
| QUO-09 · SO-08 | `quotations/convert-dialog.tsx` · `credit-panel.tsx` | dialog on QUO-02; panel on QUO-09 and SO-02 confirm |
| SO-01 | `orders/orders-screen.tsx` | `/sales/orders` |
| SO-02, SO-02a…g | `orders/order-screen.tsx` (SO-02f in `orders/payments-tab.tsx`) | `/sales/orders/[id]` (`?tab=`); `/lines` `/documents` `/purchasing` `/shipments` `/payments` `/history` redirect to the tab |
| SO-03 · 05 · 07 | `orders/order-dialogs.tsx` | dialogs on SO-02 |
| SO-04 · SO-06 | `orders/amend-dialog.tsx` · `orders/shipment-dialog.tsx` | dialogs on SO-02 |
| PI-01 | `orders/proforma-screen.tsx` (+ `proforma-paper.ts`, `proforma-send-dialog.tsx`, `bank-details.tsx`) | `/sales/orders/[id]/proforma` (`?ai=1` drafts with AI) |
| PI-02 | `orders/proforma-preview.tsx` | `app/(focus)/sales/orders/[id]/proforma/preview` |

Shared: `components/sales/shared.tsx` (status, amounts, validity, margin, chain strip, sections), `stage-moves.tsx` (board drops for all four boards), `list-query.ts` (what the list endpoints filter server-side), `pickers.tsx` (buyer/product), `ai-draft.tsx` (Draft with AI review). Tests: `components/sales/__tests__`, `tests/e2e/sales.spec.ts`, samples in `tests/e2e/samples/sales.json`.

---

## 0. How this module is wired

### Routes (Sell group, SCOPE §6)

| Route | Screen | Layout |
|---|---|---|
| `/sales` | SAL-01 Pipeline | `(app)` list page, Board default |
| `/sales/enquiries` | ENQ-01 | `(app)` list page |
| `/sales/enquiries/[id]` | ENQ-03 (+ ENQ-06 panel) | `(app)` record page |
| `/sales/quotations` | QUO-01 | `(app)` list page |
| `/sales/quotations/[id]` | QUO-02 editor | `(app)` record page (editor body) |
| `/sales/quotations/[id]/costing` | QUO-03 | tab of QUO-02 |
| `/sales/quotations/[id]/preview` | QUO-04 | `(focus)` |
| `/sales/orders` | SO-01 | `(app)` list page |
| `/sales/orders/[id]` (+ `/lines` `/documents` `/purchasing` `/shipments` `/payments` `/history`) | SO-02, SO-02a…g | `(app)` record page, URL tabs |
| `/sales/orders/[id]/proforma` | PI-01 | `(app)` record page (editor body) |
| `/sales/orders/[id]/proforma/preview` | PI-02 | `(focus)` |
| `/orders` | — | permanent redirect to `/sales` (today's Orders board, `components/orders`, is replaced by SAL-01) |

Route helpers: `SALES_ROUTES` in `lib/api/sales/conversions.ts`. Screen ids go in a comment at the top of each screen component.

### Data layer (stage 1)

| Module | What it holds |
|---|---|
| `lib/api/sales/` | generated-type aliases (`types.ts`), exact decimals (`decimal.ts`), pricing port of `pricing.py` (`pricing.ts`), cost-sheet ladder port of `costing.py` (`costing.ts`), Incoterms 2020 rules (`incoterms.ts`), status machines + labels/tones (`states.ts`), pipeline API + view model (`pipeline.ts`), chain/next step (`conversions.ts`), Draft with AI (`ai-drafts.ts`), live-update keys (`stream.ts`), shared mock DB + fixtures (`mock/`, `fixtures/`), `usePipeline`, `usePipelineBoards` |
| `lib/api/enquiries/` | `EnquiriesApi` (+ http/mock), hooks, `logic.ts` (analysis rows/summary, quote readiness, actions, follow-up due, ENQ-02 form) |
| `lib/api/quotations/` | `QuotationsApi` (+ http/mock), hooks, `logic.ts` (grid rows, paste from Excel, live totals, send/accept readiness, actions, validity, margin indicator, version compare, responses, convert form) |
| `lib/api/sales-orders/` | `SalesOrdersApi` (+ http/mock), hooks, `logic.ts` (actions, PI/shipment readiness, fulfilment summary, cancel/short-close, amend diff + floors, picks, PO split preview, proforma view/form, buyer PO, credit check) |

Rules every screen inherits from the layer:
- Hooks only (`useEnquiries`, `useQuotation`, `useSendQuotation`…). Keys come from `opKey`, so the F0 generic `useOp("get_quotation")` shares the cache; every sales key starts with `"orders"` and `invalidateSales()` refreshes lists, records, boards and the pipeline.
- Writes to existing records pass `version` → `If-Match` (412 → W-05 conflict dialog; 428 means a bug). Creates and actions carry an Idempotency-Key per logical action (`useIdempotencyKey`).
- Mock mode enforces the backend's rules (state tables, guards, reasons, 409 `has_dependents`, archived read-only, 412/428, cost redaction, AI switch → 409 `ai_feature_disabled`). The demo refuses what the server refuses, in the server's words.
- Money: decimal strings + currency, rounded once to the ISO minor unit (JPY 0, KWD 3). Never floats. `liveTotals()` gives the editor exactly the amounts the server will store.

### Endpoints not in openapi.json (`// MOCK:`)

| Endpoint | Used by | Where |
|---|---|---|
| `POST /ai/drafts {kind, subject}` | "Draft with AI" on QUO-02 and PI-01 | `lib/api/sales/ai-drafts.ts` (types hand-written until published; API_PLAN AI-09 "new") |
| `GET /parties/{party_id}/exposure` | SO-08 credit check | `lib/api/sales-orders/http.ts` (API_PLAN P1 "new") |
| `GET /orders/quotations/{id}/diff?against=` | QUO-06 | **not called**: the compare is computed client-side from two `get_quotation` reads (`compareVersions`) |

Real operations of other domains that sales reads in http mode (their mock-mode source is in the last column):

| Operation | Used by | Where |
|---|---|---|
| `list_invoices`, `list_letters_of_credit` (real) | SO-02f Payments | `lib/api/sales-orders/http.ts` `payments()`: neither list filters by order, so it reads the buyer's invoices and the LCs and keeps those with this `sales_order_id` (or an LC link to it). Mock: derived from the order (advance PI, one invoice per shipped shipment, an LC for LC orders) |
| `list_bank_accounts` (real) | PI-01 bank details | `lib/api/sales-orders/hooks.ts` `useCompanyBankAccounts`; mock registered only if Settings (SET-04) hasn't |

### Roles and permissions (backend `permissions.py`)

| Permission | Who | Sales effect |
|---|---|---|
| `trade:read` | every role incl. viewer | see lists and records |
| `trade:write` | owner, admin, sales, operations, purchasing | create, edit, send, convert, amend, cancel; request margin approval |
| `approvals:decide` | owner, admin, sales, operations, purchasing, finance | approve/reject a margin below the floor (within their approval limit, never their own quotation) |
| `records:archived` | owner, admin | restore archived enquiries/quotations/orders, see archived in lists |
| costs visible (`finance:read` or `trade:write`) | not viewers | supplier costs, suppliers on sales lines, margins, cost sheet; otherwise fields are `null` and the UI shows "Hidden for your role" |

Hide actions a role can't take (`usePermission`); disable with the reason from the `…Actions()` helpers when the state can't. AI surfaces disappear when the feature is off (`useAiFeature`), manual twins keep working.

### Global / pack notes (whole module)
- Buyers anywhere: currency per document from the buyer (EUR, USD, GBP, JPY, KWD, AUD in fixtures); totals per currency on boards; pipeline values in the workspace base currency with the FX note for unconverted currencies (never guessed).
- Incoterms 2020 everywhere; named place required before a price leaves (quotation sent, PI issued); sea-only terms flagged for other modes.
- Export incentives on the cost sheet come from the workspace's country pack (`available_incentives`: RoDTEP, drawback for the India pack; other packs differ). Nothing in the UI hard-codes a country.
- Dates render in the tenant zone; validity ("valid all of its last day") is a date, not a time.
- Documents (quotation, PI) render in the buyer's language when the template exists (print module).
- RTL: numbers, refs and amounts stay LTR inside RTL; grid columns mirror.

### Live updates
`lib/api/sales/stream.ts` registers with the F0 stream registry (`registerSalesStream()`, on module load): `requirement.*`, `quotation.*`, `sales_order.*` events refresh the `"orders"` prefix (lists, records, boards, pipeline) besides the default subject domain, plus the record's audit and follow-ups; a margin awaiting approval raises an attention toast. Mock adapters announce every write on the mock stream (`withEvents`), so other open screens refresh as they would from `GET /stream`.

---

## SAL-01 Sales pipeline · `/sales` · Page · C1 · Rework

**Purpose.** One board of the whole funnel: enquiries, quotations and orders by stage, with value per stage. Replaces today's Orders board.

**Layout.** List-page pattern (W-01). Header: "Pipeline", total open value in base currency, view tabs Board · Table, primary "New enquiry", more menu (Export, Show closed). Filter bar: buyer, owner (P1), search, "Show closed". Board: three column groups (Enquiries: New · Analysing · Quoted | Quotations: Draft · Sent | Sales orders: Draft · PI issued · Confirmed · Partially shipped · Shipped), each head with count, value in base currency and per-currency totals on hover; cards show ref, buyer, value, status chip, next step, validity/follow-up countdown. Conversion strip above the board (with closed): enquiry → won %, quotation accepted %. Table view: one row per record with kind column.

**Data.**
- Heads: `get_sales_pipeline` `GET /orders/pipeline?customer_id&include_closed` → `usePipeline`, `pipelineView()` (columns, conversion rates, `fxNote`), `columnTone()`.
- Cards: `list_requirements`, `list_quotations`, `list_sales_orders` with `group_by=stage&show_empty=true` → `usePipelineBoards()`.
- View preferences: `get_view_preference`/`put_view_preference` `GET/PUT /me/view-preferences/sales-pipeline` (F0 patterns).

**Interactions.** Drag only within a kind and only where the table allows (enquiry → lost needs ENQ-04; quotation draft → sent opens the send flow; sent → expired; order pi_issued → confirmed); illegal drops shake and explain (`transitionRefusal`). Click a card → its record. Keyboard: arrow keys move focus between cards, Enter opens.

**States.** Skeleton board; empty ("Enquiries you receive by email, WhatsApp or the portal appear here" + New enquiry + Import from Excel); FX note when a currency has no rate; error with retry; offline banner.

**Roles.** All read; drag/primary action need `trade:write`.

**AI twin.** Cards read by AI show the AI mark ("Read by AI"); new enquiries arrive via Smart inbox (T). Manual twin: everything here works with AI off.

**Acceptance.** Board shows 9 open enquiries, 7 quotations, 6 orders in the demo; value per stage in USD with per-currency hover; "Show closed" adds Won/Lost/Accepted/Rejected/Expired/Closed/Cancelled and the conversion strip; an illegal drop is refused with the backend's sentence; `/orders` redirects here.

---

## ENQ-01 Enquiries · `/sales/enquiries` · Page · C1 · Rework

**Purpose.** Every buyer requirement (RFQ) and where it stands.

**Layout.** List page: title + count, Table · Board (by stage or buyer), primary "New enquiry", more (Import, Export, Archived). Quick filters: Mine, New today, Needs review (AI), Follow-up due. Columns: Ref, Buyer (or "Prospect"), Lines summary, Indicative value (`indicativeValue`, "~"), Source (`SOURCE_LABELS`), Received, Status, Next follow-up (`nextFollowUp`, overdue in warn), AI status. Phone: cards.

**Data.** `list_requirements` `GET /orders/requirements?status&customer_id&q&cursor&limit` → `useEnquiries` (cursor pages); board `group_by=stage|customer` → `useEnquiryBoard` (no totals: enquiries carry no amounts). Export `create_export` `POST /exports`; import `upload` `POST /imports` (P data module). Archived: `include_archived` via the F0 list pattern (owners/admins).

**Interactions.** Row → ENQ-03. Bulk: assign (P1), export, archive (only new/analysing; others explain). Board drag uses the requirement table (`REQUIREMENT_TRANSITIONS`); lost/cancelled open ENQ-04 for the reason.

**States.** Loading skeleton, empty (+ "Import from Excel"), filtered-empty, error, archived banner in the archived view.

**Roles.** Read: all; create/import/archive: `trade:write`; restore: owners/admins.

**AI twin.** "Needs review" chip from `requirement_analysis.status`; AI-created enquiries (from inbox) show the AI mark. Off → column hidden.

**Acceptance.** Search "savanna" finds RFQ-26-0234; status filter works; cursor paging loads more at 50; archived enquiries vanish from the default list.

## ENQ-02 New enquiry · Dialog · C1 · New

**Purpose.** Type in an enquiry received by phone or in person.

**Layout.** Sheet on phone, dialog on desktop. Fields: Buyer (party picker, or "New prospect" name), Source (email/WhatsApp/phone/portal/typed in), Introduced by (the inventory's "agent": a commission intermediary; the UI never says "agent"), Lines (product picker or free text, qty + unit, target price), Currency, Destination (country + port pickers, UN/LOCODE), Incoterm + place, Required by. "Create and add another".

**Data.** `create_requirement` `POST /orders/requirements` (Idempotency-Key) → `useCreateEnquiry`. Form model `emptyEnquiryForm`, `validateNewEnquiry` (keys like the API's 422 `lines.0.quantity`), `toRequirementCreate` (prospect and "introduced by" go into notes until parties carry them).

**Interactions.** Enter in the last line adds a line; paste multi-line text into lines (P1). 422 field errors map to fields via `ApiError.fieldErrors`.

**States.** Inline validation, saving, server error with field mapping.

**Roles.** `trade:write`.

**AI twin.** "Paste the buyer's message" → Smart inbox analysis creates the enquiry (T, inbox module); manual form stays.

**Acceptance.** Creating with a prospect and two lines returns RFQ-26-0245 (demo) and opens ENQ-03; DDU is refused with "Use DAP"; quantity without unit is refused.

## ENQ-03 Enquiry record · `/sales/enquiries/[id]` · Page · C1 · Rework

**Purpose.** One enquiry: what the buyer asked, what we did, what's next.

**Layout.** Record page (W-02). Header: ref chip, buyer chip, status, key facts (received, source, destination, Incoterm, required by, indicative value), primary = `nextStep()` ("Analyse with AI" / "Draft quotation" / "Log follow-up"), secondary: Mark lost, Cancel, Reopen, more (Archive, Copy link). Tabs: Overview (lines grid read-only + terms, editable inline while editable), Quotations (revision chain, `QuotationRevision[]`), Follow-ups (log + ENQ-05), Messages (source message + thread, N module), Files, History. Right rail: AI analysis panel (ENQ-06), next follow-up, credit (from analysis), related records (`salesChain`).

**Data.** `get_requirement` `GET /orders/requirements/{id}` → `useEnquiry`; edit `update_requirement` `PATCH` (If-Match) → `useUpdateEnquiry`; transitions `transition_requirement` `POST …/transitions {to, reason}` → `useTransitionEnquiry`; archive `delete_requirement` (If-Match), restore `restore_requirement`; draft quotation `draft_quotation` `POST …/draft-quotation {currency?, incoterm?, payment_terms?, valid_until?}` → `useDraftQuotationFromEnquiry` (then route to QUO-02); follow-ups `list_interactions`/`log_interaction`; history `audit_log` `GET /audit?subject_type=requirement&subject_id=`; files `list_files`/`upload_file`.

**Interactions.** "Quote" disabled with the reason from `quoteReadiness` (no buyer, no lines, missing qty/unit). Editing allowed in new/analysing/quoted/lost (`REQUIREMENT_EDITABLE`). Archive only new/analysing and without live quotations/orders → otherwise 409 dialog listing dependents (W-04).

**States.** Loading, not found, archived (banner + read-only + Restore for owners/admins), won/cancelled read-only, 412 conflict on edit, AI off (panel hidden).

**Roles.** Read all; actions `trade:write`; restore `records:archived`.

**AI twin.** ENQ-06 panel; AI-filled fields carry the AI mark with confidence and evidence.

**Acceptance.** RFQ-26-0233 shows r1 superseded and r2 sent; "Draft quotation" on RFQ-26-0241 explains that line 2 has no quantity; archive of RFQ-26-0235 shows the dependent QT-26-0125.

## ENQ-04 Mark lost · Dialog · C1 · New

**Purpose.** Close an enquiry as lost with a reason (kept on the audit trail).

**Layout.** Reason (chips from `LOST_REASONS` + other), note, "Mark lost".

**Data.** `transition_requirement` `{to: "lost", reason}` built by `lostTransition(reason, note)`; reopen = `{to: "new"}`; cancel = `{to: "cancelled", reason}`.

**States.** Reason required (server: "Give a reason."); 409 when the status table refuses.

**Roles.** `trade:write`.

**AI twin.** Suggested reason from the thread (P1).

**Acceptance.** Without a reason the button is disabled; after marking lost, the board moves the card and "Reopen" appears.

## ENQ-05 Log follow-up · Dialog · C1 · New

**Purpose.** Record a call, email, meeting or note with the next step and date.

**Layout.** Kind (call/email/WhatsApp/meeting/visit/follow-up/note), direction, contact (from the buyer), when, duration, what happened, outcome, next step + date.

**Data.** `log_interaction` `POST /interactions {subject_type: "requirement"|"quotation", subject_id, kind, summary, occurred_at, next_step, next_step_at, …}` → `useLogFollowUp`; list `list_interactions` `GET /interactions?subject_type&subject_id` → `useEnquiryFollowUps`. Due date shown by `nextFollowUp()`.

**States.** Summary required; saving; error.

**Roles.** `trade:write`.

**AI twin.** Voice note → transcript → follow-up to confirm (T voice notes).

**Acceptance.** Logged call appears first in the log and moves "Next follow-up" in ENQ-01.

## ENQ-06 AI analysis · Panel on `/sales/enquiries/[id]` · AI · Exists

**Purpose.** The requirement as AI read it, with confidence and evidence, ready to fill the quotation.

**Layout.** Right-rail panel with the AI mark. Summary line (`analysisSummary`: completed / needs review, gaps, low confidence count). Field list (`analysisRows`): label, value or "Not stated" (warn), "Suggested by AI · 93% confident" (`confidenceText`), "Check this" under 0.85, evidence quotes (click → message/document at the span). Sections: product matches (exact/semantic, unmatched lines), credit (limit, open, available, over limit), term deviations, required documents, compliance notes, clarifying question (sent through Approvals). Actions: "Draft quotation" (fills from analysis), "Analyse again", "Ask the buyer" (clarifying question → approval).

**Data.** `requirement_analysis` `GET …/analysis` → `useEnquiryAnalysis` (null before the first run); `analyse_requirement` `POST …/analyse` → `useAnalyseEnquiry` (409 `ai_feature_disabled` when off); `draft_quotation`.

**States.** Never analysed ("Analyse with AI"), running (shimmer), needs review, completed, AI off (panel hidden; manual editing of lines is the twin).

**Roles.** Read all; analyse/draft `trade:write`.

**Acceptance.** RFQ-26-0234 shows Packing and Delivery window as Not stated, currency inferred and flagged, two product matches, a term deviation; "Draft quotation" creates a CIF draft missing freight and insurance.

---

## QUO-01 Quotations · `/sales/quotations` · Page · C1 · New

**Purpose.** All live quotations by status, buyer and validity; what's expiring.

**Layout.** List page: Table · Board (stage/buyer). Quick filters: Mine, Expiring soon (≤ 3 days, `validity()`), Waiting for margin approval, Drafts. Columns: Ref + revision, Buyer, Total (currency), Margin % (hidden without costs), Incoterm + place, Valid until (countdown tone), Status, Sent. Board columns show per-currency totals. Superseded revisions hidden (default server filter); toggle "Show superseded".

**Data.** `list_quotations` `GET /orders/quotations?status&customer_id&requirement_id&q&group_by&show_empty&cursor&limit` → `useQuotations`, `useQuotationBoard`.

**Interactions.** Board drag: sent → expired (`useExpireQuotation`), sent → rejected (reason dialog, `useRejectQuotation`), draft → sent opens the send flow (QUO-02); others refused with the server's sentence.

**States.** Skeleton, empty ("Quotations you draft from enquiries appear here" + New quotation), error, cost-hidden column.

**Roles.** Read all; actions `trade:write`.

**AI twin.** Drafted-by-AI chip on quotations from ENQ-06/Purser.

**Acceptance.** 12 live quotations in the demo; QT-26-0118 flagged "Valid 2 more days"; Sent column totals EUR and USD separately.

## QUO-02 Quotation editor · `/sales/quotations/[id]` · Page · C1 · New

**Purpose.** Build and send the offer: header terms, priced lines, charges, totals, margin.

**Layout.** Record page with the editor as body (large record → page with autosaved draft, plan §5.3). Header: ref + revision, buyer, status, validity countdown, margin indicator (`marginIndicator`), primary = `nextStep()` ("Approve & send" / "Finish pricing" / "Request margin approval" / "Convert to sales order"), secondary: Preview, Revise, Record response, Reject, Draft with AI, more (Archive, Duplicate P1, Copy link). Sections: Terms (buyer, currency, Incoterm + named place, payment terms from the catalogue, validity), **Lines GridEditor** (product picker in cell, description, packing, qty, unit, unit price, discount %, line total, HS from product, unit cost + supplier when costs visible), Charges (freight / insurance amount or rate + cover / header discount — shown per `chargeRules(incoterm)`), running total bar (subtotal, discount, goods, freight, insurance, total, margin), Notes. Tabs: Lines · Costing (QUO-03) · Versions (QUO-05/06) · Responses (QUO-08) · Messages · Files · History.

**Grid editor (plan §5.6).** Rows: `rowsFromLines`, `emptyGridRow`, blank trailing row; keyboard navigation (F0 GridEditor); paste from Excel → `parsePaste(text, columns?)` (header row auto-mapped, else mapping dialog; numbers via `parseNumberCell`, thousand separators and decimal comma); per-cell validation `validateRow`/`validateRows` (same rules as the server); exact live totals `liveTotals(rows, terms)` (identical to stored amounts; shows `missingText` and pricing errors without throwing); product pick → price lookup `lookup_price` `GET /price-lists/lookup?product&buyer&qty&unit&currency&incoterm` → `usePriceLookup` (price_source `price_list` + ref); save → `updateBody(rows, terms, header, {includeCosts})`.

**Data.** `get_quotation` → `useQuotation`; `update_quotation` `PATCH` (If-Match; drafts only) → `useUpdateQuotation`; `create_quotation` (new) → `useCreateQuotation`; payment terms `list_payment_terms` `GET /payment-terms`; margin floor `get_approval_limits` `GET /settings/approval-limits`; **send** → `useSendQuotation` = `transition_quotation {to:"sent"}` (server checks pricing complete, named place, validity, margin floor; enquiry → quoted) then `send_message` `POST /messages {party_id, contact_ids, channel, subject_type:"quotation", subject_id, document_ids:[document.document_id], …}` — the person's send is the approval; the result is scheduled with an undo window ("Sending in 0:42 · Undo"). If the message fails after the status changed, `messageError` is set: show "Marked sent — the email couldn't go. Send again." Without contacts ("Mark as sent") send `message: null`.

**Interactions.** Autosave draft (debounced PATCH with If-Match; 412 → conflict dialog field by field). Send disabled with the first problem from `sendReadiness`. Ctrl/Cmd+Enter saves; Ctrl/Cmd+Shift+Enter opens send.

**States.** Loading, read-only when not draft ("Revise it instead"), archived, cost-hidden (cost/supplier columns removed, margin "Hidden for your role"), incomplete pricing (bar lists what's missing), pricing error (422 copy inline), below floor (block tone + request approval), AI off, 412.

**Roles.** Edit/send `trade:write`; margin decide `approvals:decide`; costs per §0.

**AI twin.** "Draft with AI" (`useDraftQuotationWithAi` → `requestAiDraft({kind:"quotation"})`, MOCK `/ai/drafts`): ghost values for empty fields (named place, payment terms, unpriced lines, freight estimate, insurance rate, validity), review panel field by field (`draftConfidence`, "Why?" reason + sources), accept all/per field (`applyDraft(body, draft, paths|"all")`), then save as usual. Nothing saves itself.

**Global.** Currency minor units (JPY quotation shows no decimals, KWD three); Incoterm named place by place kind; quotation PDF in the buyer's language (print).

**Acceptance.** QT-26-0125 sends (enquiry becomes Quoted; message scheduled with undo); QT-26-0124 refuses with "Still missing: the price on line 2, insurance"; QT-26-0122 refuses below floor until approved; pasting a 3-column sheet maps columns; live total equals the saved total to the cent; JPY lines show no decimals.

## QUO-03 Cost sheet · `/sales/quotations/[id]/costing` · Tab · C1 · New

**Purpose.** Cost each line, add cost elements by basis, FX and incentives, see the Incoterm ladder EXW → DDP, solve the margin from a target price, apply prices to the draft.

**Layout.** Two panes (stack on phone): inputs (per line: unit cost, cost currency, packing per unit, target unit price; elements table: code, basis per unit/per lot/percent, amount or rate, currency, line, cover for insurance; FX rates; incentives from the pack; target margin; target Incoterm) and the ladder (EXW…DDP columns; per term price total, cost, percentages, margin %, incentives, margin with incentives; selected term highlighted; per-line unit prices; component breakdown by stage). Footer: "Save", "Save and apply to quotation" (draft only).

**Data.** `get_cost_sheet` `GET …/cost-sheet` → `useCostSheet` (before first save `exists:false`, `version:0`, lines prefilled); `put_cost_sheet` `PUT …/cost-sheet` with `If-Match` = the **sheet's** version (`W/"0"` first) → `useSaveCostSheet` (`apply_to_quotation` writes prices at the quotation's term, freight/insurance as charges); live ladder while typing `calculate_costing` `POST /costing/calculate` → `useCostingPreview` (stateless) — or locally with `calculateCosting()` (exact port of `costing.py`, identical numbers) for instant feedback.

**States.** Not costed yet; computing; costing error (422 copy: "Give a target margin, or a target price on every line", "Add an exchange rate from INR to USD…", "…leave nothing to cover the costs at CIF"); apply refused on non-drafts (`apply_needs_draft`); cost-hidden roles don't see the tab.

**Roles.** View/edit need costs visible + `trade:write`.

**AI twin.** "Suggest costs" from the latest supplier POs and freight quotes (P1).

**Global.** Incentives list comes from the country pack (`available_incentives`); none shown for packs without programmes or for imports.

**Acceptance.** Saving QT-26-0125 with margin 20% and freight 1,850 per lot shows DAP selected; applying makes the quotation margin 21.56% (freight is pass-through); FOB-only quote with freight is refused on apply as the server does.

## QUO-04 Quotation preview · `/sales/quotations/[id]/preview` · Focus · C1 · New

**Purpose.** The quotation PDF on letterhead; download; send from here.

**Layout.** Focus layout: document canvas (paged), right panel with template/language picker, Download PDF, Send (QUO-02 send flow), Back to editor.

**Data.** Before generation: `preview_document` `POST /documents/generate/preview {type:"QUOTATION", quotation_id}` (text/html, owned by the print module's preview component); after send: `generated_document_html` `GET /generated-documents/{id}/html`, download `export_generated_document` `GET …/export`. `quotation.document` carries the latest generated version.

**States.** Rendering skeleton, template missing (link to Settings › Templates), offline.

**Roles.** Read all; send `trade:write`.

**Acceptance.** Preview renders the PRN-01 layout with lines and validity; Download gives the PDF; language switch re-renders.

## QUO-05 Revise quotation · Dialog · C1 · New

**Purpose.** Create the next revision (v2), keeping v1 read-only.

**Layout.** Reason; optional "Start from the buyer's counter-offer" (pick a recorded response; preview via `counterOfferPreview` showing old → new price/qty and new total); "Create revision".

**Data.** `revise_quotation` `POST …/revise {reason, response_id?}` → `useReviseQuotation` (returns the new draft; route to it). Versions `list_quotation_versions` → `useQuotationVersions`.

**States.** Only sent/rejected/expired revise ("Only a sent, rejected or expired quotation can be revised."); archiving the new draft brings the previous one back (server rule).

**Roles.** `trade:write`.

**Acceptance.** Revising QT-26-0121 r2 creates r3 draft and r2 shows Superseded; archiving r3 returns r2 to Sent.

## QUO-06 Version compare · Drawer · P1 · New

**Purpose.** Side-by-side diff of two revisions.

**Layout.** Drawer: two revision pickers, header changes table (field, from, to), lines (added / removed / changed with field changes), totals delta.

**Data.** `list_quotation_versions` + two `get_quotation` reads → `compareVersions(older, newer)` (header + lines matched by product). The planned `GET …/diff?against=` is not used.

**Acceptance.** Comparing QT-26-0121 r1 and r2 shows the unit price 3.95 → 3.75 and validity change.

## QUO-07 Request margin approval · Dialog · C1 · New

**Purpose.** A margin below the workspace floor goes to an approver before the quotation can be sent or accepted.

**Layout.** Margin vs floor, total, note to the approver, "Request approval". Approver view (same dialog, or the Approvals card): Approve / Reject with note.

**Data.** `decide_margin_approval` `POST …/margin-approval {decision: requested|approved|rejected, note}` → `useDecideMargin`; floor from `margin_approval.floor_pct` (or `get_approval_limits`). Server rules mirrored in mock: request needs `trade:write` and a margin below the floor; approve/reject need `approvals:decide`, an approval limit ≥ the quotation total (in the limit's currency), and not the preparer or requester (`margin_self`); owners always may; a later lower margin voids the approval.

**States.** Not below floor (action hidden), requested (chip "Approval requested"), approved, rejected, refusals with the server's copy (`margin_self`, `margin_no_limit`, `above_approval_limit`).

**Roles.** As above.

**Acceptance.** QT-26-0122 shows "Below floor · approval requested"; the owner approves, then Send works; a colleague who requested it can't approve their own.

## QUO-08 Record buyer response · Dialog · C1 · New

**Purpose.** Capture what the buyer said per line: accepted, rejected or counter-offer (price/qty).

**Layout.** Channel, received at, per line: decision segmented control, counter price, counter qty, note; overall note; outcome preview (`previewOutcome`).

**Data.** `record_quotation_response` `POST …/responses` → `useRecordResponse`; form `emptyResponseForm`, `validateResponse`, `responseBody`. Responses list on `quotation.responses`.

**States.** Only on sent quotations (`response_needs_sent`); counter needs price or qty; each line once.

**Roles.** `trade:write`.

**AI twin.** Smart inbox proposes the response from the buyer's email (T).

**Acceptance.** Recording a counter at 2.65 on QT-26-0118 line 1 + accept line 2 gives "Mixed"; "Revise from counter-offer" carries 2.65 into r2.

## QUO-09 Convert to sales order · Dialog · C1 · New

**Purpose.** The buyer accepted: create the sales order (and optionally the PI) from the quotation. The buyer's PO file can be dropped here; it's uploaded to the new order's files (`upload_file`, subject `sales_order`) after the order exists, and a failed upload doesn't undo the order.

**Layout.** Lines to confirm (read-only from the quotation), buyer PO number + date, attach PO (Files), payment method, advance (% or amount), latest shipment date, "Issue proforma now" toggle, credit check panel (SO-08, P1). "Create sales order".

**Data.** `accept_quotation` `POST …/accept {customer_po_number, customer_po_date, payment_method, advance_pct|advance_amount, latest_ship_date, issue_pi}` → `useAcceptQuotation` (returns `{quotation, sales_order}`; route to the order). Form: `convertDefaults(q)` (advance from the payment term), `validateConvert`, `acceptBody`. Readiness `acceptReadiness` (sent, not expired by date, margin cleared, every line has a product). Enquiry becomes Won.

**States.** Expired ("Revise it before accepting"), unmatched lines (list them), advance both/too large, credit over limit (warn; confirm anyway is the owner's call).

**Roles.** `trade:write`.

**Acceptance.** Converting QT-26-0118 with PO "RH-PO-5521", 30% advance and "Issue proforma" creates SO in PI issued with PI number and the enquiry shows Won.

---

## SO-01 Sales orders · `/sales/orders` · Page · C1 · New

**Purpose.** All orders by status; shipped vs balance per order.

**Layout.** List page: Table · Board (stage/buyer). Columns: Ref, Buyer, Buyer PO, PI number, Total, Shipped vs balance bar (`fulfilmentSummary` per row), Latest ship date (countdown), Payment method, Status. Board totals per currency.

**Data.** `list_sales_orders` → `useSalesOrders`, `useSalesOrderBoard`; shipped vs balance: `get_sales_order_fulfilment` per visible row → `useFulfilments(ids)` (cached; the list endpoint has no shipped quantities — see gaps).

**Interactions.** Board drag per `SALES_ORDER_TRANSITIONS` (draft → PI issued runs issue-proforma; → cancelled asks a reason).

**States.** Skeleton, empty, error.

**Roles.** Read all; actions `trade:write`.

**Acceptance.** SO-26-0038 shows 40,000 of 75,000 shipped; board Confirmed totals AUD and USD separately.

## SO-02 Sales order record · `/sales/orders/[id]` · Page · C1 · New

**Purpose.** One order and every action on it.

**Layout.** Record page. Header: ref, buyer, status, PI number, key facts (total, advance/balance, latest ship date, payment method), primary = `nextStep()` (Issue proforma / Confirm order / Create purchase orders / Create shipment / Close order), secondary from `salesOrderActions` (Amend, Issue PI, Create shipment, Create POs, Cancel or short-close, Attach buyer PO, Draft PI with AI), more (Archive, Copy link, Print). Chain strip (`salesChain`). Tabs SO-02a…g.

**Data.** `get_sales_order` → `useSalesOrder`; `update_sales_order` (If-Match; price fields only on draft, else open fields) → `useUpdateSalesOrder`; `transition_sales_order {to, reason}` → `useTransitionSalesOrder`; archive `delete_sales_order` (hand-typed drafts only; dependents → 409), `restore_sales_order`.

**States.** Archived, closed/cancelled read-only, cost-hidden, 412.

**Roles.** As §0.

**Acceptance.** Every action disabled shows the reason from `salesOrderActions`; cancelling a partially shipped order is refused with "Short-close its lines instead."

### SO-02a Overview and terms · Tab
Buyer PO (number, date, file), consignee/notify (party pickers, shipment module reuses), Incoterm + place, payment terms + method, advance %, LC link (K module), tolerance/inspection/marking as notes (until fields exist — gap), partial/transhipment. Edits via `update_sales_order` (draft) or amend (SO-04) after the PI. Payment terms from `list_payment_terms`.

### SO-02b Lines and schedule · Tab · `/lines`
Lines grid (read-only after draft) with ordered, cancelled, allocated, shipped, balance, unallocated, purchased per line (`get_sales_order_fulfilment` → `useFulfilment`, `fulfilmentRow`), shipments per line (ref, ops state, shipped), cancellations, unconverted units warning. Delivery schedule (partial shipments) = shipments listed by ETD (P1: planned schedule). Actions: Cancel / short-close (SO-05), Create shipment (SO-06).

### SO-02c Documents required · Tab · `/documents`
`get_sales_order_requirements` `GET …/requirements?mode=sea|air|…` → `useRequiredDocuments`: documents with level, provider, needed-by stage, lead time, reasons (rule hits from packs — pack code/version), status; packs used; facts. Mode switch re-evaluates. Labels come from the packs (global).

### SO-02d Purchasing · Tab · `/purchasing`
Linked POs (`sales_order.purchase_orders`: ref, supplier, status → G module record), "Create purchase orders" (SO-07). Hidden supplier names for cost-hidden roles.

### SO-02e Shipments · Tab · `/shipments`
Shipments from fulfilment (ref, status, ops state, quantities) → H module records; "Create shipment" (SO-06).

### SO-02f Payments · Tab · `/payments` (C5)
Summary (`orderPaymentsSummary`): invoiced, still to invoice, received, outstanding (overdue in red), the advance (amount, % and received / due before production) and the payment method. The LC that pays the order (number, issuing bank, status, amount, undrawn, latest shipment, expiry → `/letters-of-credit/[id]`), or a warning when the order is paid by LC and none is recorded. Invoices raised against the order (advance PI and one commercial invoice per shipment: number, kind, issued, due with days overdue, total, outstanding, status → `/payments/invoices/[id]` for `finance:read`); cards on phones. Data `useOrderPayments` (`list_invoices` + `list_letters_of_credit`, filtered to the order). Read-only here; amounts hidden for roles that can't see them.

### SO-02g History · Tab · `/history`
Amendments (`list_sales_order_versions` → `useSalesOrderVersions`: version no, reason, field changes, snapshot; costs redacted for cost-hidden roles) above the field-level audit trail (`audit_log`, W-06).

## SO-03 Attach buyer PO · Dialog · C1 · New
Upload the PO file (`upload_file` `POST /files` with `subject_type: sales_order`), PO number, PO date → `update_sales_order {customer_po_number, customer_po_date}` (`attachPoBody` validation). Allowed while the order is open (non-price field). AI twin: read the PO number/date from the uploaded file (document reading, T).

## SO-04 Amend order · Dialog · C1 · New
**Purpose.** Change an agreed order with a reason; new version; issued PI re-drafted with the same number.
**Layout.** Changed fields form (header terms) + lines grid (keep ids; add; remove), reason required, diff preview.
**Data.** `amend_sales_order` `POST …/amend {reason, changes:{…, lines?}}` (If-Match) → `useAmendSalesOrder`; body from `amendBody(so, edited, reason)` (only changed fields; full line list when any line changed; null = "Nothing to amend"); pre-check `validateAmend(so, fulfilment, body)` with floors from `amendFloors` (qty ≥ cancelled + allocated; product/unit can't change on lines in use; lines in use can't be removed). Currency can't change (different order).
**States.** Amendable statuses only (draft, PI issued, confirmed, partially shipped); 409 copy from the server.
**Acceptance.** Raising SO-26-0038 to 80,000 creates amendment 2 and PI version +1; lowering below 60,000 is refused with the minimum.

## SO-05 Cancel or short-close · Dialog · C1 · New
Per line: "Cancel quantity" or "Short-close the open balance", reason. Open = ordered − cancelled − allocated (`openToCancel`); `validateCancel` mirrors the server. Data `cancel_sales_order_line` `POST …/lines/{line_id}/cancel {qty?, reason}` → `useCancelSalesOrderLine`. Allowed on PI issued/confirmed/partially shipped/shipped. Whole-order cancel = `transition {to:"cancelled", reason}` (draft/PI issued/confirmed only).
**Acceptance.** SO-26-0040 line 1 allows cancelling up to 3,000 (3,000 on EXP-0427); short-close records the rest.

## SO-06 Create shipment from order · Dialog · C2 · New
Pick lines and quantities (default = unallocated balance, `defaultPicks`), optionally add lines from other open orders of the same buyer (combine), mode, origin/destination, POL/POD, ETD/ETA, owner, packing material. Validation `validatePicks` (≤ unallocated, one buyer). Data: `create_shipment_from_order` `POST …/shipments` (`copy_lines` true when shipping everything; with picks: empty shipment then `add_line` `POST /shipments/{id}/lines` per pick with If-Match on the shipment version, value from `pickValue`) → `useCreateShipmentFromOrder`; route to the shipment (H). Preconditions (`shipmentReadiness`): confirmed or partially shipped, payment method and Incoterm set.
"Add other orders for {buyer}" lists the buyer's other confirmed or partly shipped orders with something left to ship (`useCombinableOrders`); ticking one adds its unallocated lines as picks.
**Acceptance.** Shipping 1,000 of SO-26-0040 line 1 creates EXP-0432 and the line's allocated becomes 4,000. From SO-26-0038, adding SO-26-0047 (same buyer, Great Lakes) puts both orders' lines on one shipment; a pick from another buyer's order is refused (`buyer_mismatch`).

## SO-07 Create purchase orders · Dialog · C1 · New
Preview with `poSplitPreview(so, orderedLineIds, supplierIds?)`: one group per supplier with lines and cost total, skipped lines (already ordered / no supplier / not selected), blockers (not confirmed; no lines; missing costs). Options: suppliers to include, cargo-ready date, Incoterm + place, payment terms. Data `create_purchase_orders` `POST …/purchase-orders` → `useCreatePurchaseOrders` (returns POs + skipped; route to G module). Supplier costs are in the order currency (ADR 0023). Hidden for cost-hidden roles.

## SO-08 Credit check · Panel · P1 · New
Exposure vs limit when confirming (QUO-09, SO-02 confirm): limit, open orders, open/overdue invoices, available, this order, after; tone block when over. Data `GET /parties/{party_id}/exposure` (**MOCK**, not in openapi.json) → `useCreditExposure`, `creditCheck(exposure, order)`. Never blocks by itself; the person decides (owner approval when over, P1 policy).

## PI-01 Proforma editor · `/sales/orders/[id]/proforma` · Page · C1 · New
**Purpose.** The proforma invoice generated from the order: payment method, advance %, beneficiary/bank details for an LC, latest shipment date; draft or final.
**Layout.** Split view (plan §5.7): form left (payment method, advance % or amount, latest shipment date, partial/transhipment, beneficiary and bank details / notes, PI date), live preview right (PI-02 renderer). Header: PI number (or "Not issued"), state (`proformaView().state`: not issued / draft / final), version; primary "Issue proforma" (`proformaReadiness`), secondary "Draft with AI", "Preview", "Send".
**Data.** Order `get_sales_order`; save route from `proformaView().saveRoute`: draft order → `update_sales_order` (`proformaChanges(form)`), after the PI → `amend_sales_order` with a reason (re-drafts the PI, same number), closed/cancelled → locked. Issue `issue_proforma` `POST …/issue-proforma {pi_date?}` → `useIssueProforma`. Form: `proformaForm`, `validateProforma` (LC needs beneficiary details). Bank details: pick one of the company's receiving accounts (`useCompanyBankAccounts`, the order's currency and the default first) and "Add to notes" writes the remittance block (`bankDetailsText`: bank, holder, account or IBAN, SWIFT/BIC, routing code, intermediary; masked accounts print the last four digits) into the PI notes, replacing an earlier block (`withBankDetails`). The order has no bank field, so the notes carry it; the paper keeps its line breaks.
**AI twin.** "Draft with AI" (`useDraftProformaWithAi`, MOCK `/ai/drafts` kind `proforma`): payment method and advance from the terms, latest ship date from the enquiry window, partial shipments, LC beneficiary text — ghost values, accept per field, save.
**Global.** PI in the buyer's language; beneficiary as the bank will see it; currency minor units.
**Acceptance.** SO-26-0046 issues PI-26-0079 (draft document); editing advance after issue asks for an amendment reason; an LC order without beneficiary text is refused.

## PI-02 Proforma preview · `/sales/orders/[id]/proforma/preview` · Focus · C1 · New
PI PDF (PRN-02 layout from the print module) via `preview_document {type:"PI", sales_order_id}` before issue / `generated_document_html` for `proforma_document.generated_document_id`; Download (`export_generated_document`); Send → `send_message` with the PI document (`subject_type: sales_order`), scheduled with undo (the person's send is the approval).

---

## Test data (demo fixtures, `lib/api/sales/fixtures`)

Buyers: Germany (EUR), UAE, Brazil, Kenya, Vietnam, USA, UK (GBP), Japan (JPY, 0 decimals), Kuwait (KWD, 3 decimals), Netherlands, Mexico, Australia (AUD), Nigeria (prospect, no limit). 14 enquiries (every status, one archivable, one without buyer, one with missing qty), 13 quotations (revision chain with counter-offer, margin below floor with approval requested, incomplete CIF, expired, rejected, accepted → orders, JPY and KWD), 9 sales orders (draft → closed and cancelled, amendment, short-close, partial shipments, supplier POs; SO-26-0047 is a second open order for SO-26-0038's buyer, for combined shipments). `resetSalesMock({costsVisible, role, me, aiEnabled, marginFloorPct})` switches the demo person for tests and the dev catalogue.

## Known gaps (for stage 2 and the backend)

1. SO-01 "shipped vs balance": the list endpoint has no shipped quantities; stage 2 reads fulfilment per visible row (`useFulfilments`). A list field would save N calls (backend request).
2. SO-02a tolerance, inspection and marking have no fields on the order; kept in notes until the backend adds them.
3. SO-06 picking lines across orders relies on `add_line` per pick (shipments domain) after an empty `create_shipment_from_order`.
3a. SO-02f: `list_invoices` and `list_letters_of_credit` have no `sales_order_id` filter; the tab reads the buyer's invoices (up to 200) and the LCs (up to 200) and filters on the client. A filter would make it one exact call each.
3b. PI-01: the sales order has no bank-account field; the chosen account is written into the PI notes. A `bank_account_id` on the order (or PI) would let the template print it from the record.
3c. SO-07: per-line supplier costs come from the order lines; the split request has no per-line cost or date overrides.
4. QUO-06 diff endpoint is P1/new; compare is client-side.
5. `/ai/drafts` and `/parties/{id}/exposure` are `// MOCK:`.
6. Approval-limit settings and payment terms are read through other modules' endpoints (Settings/Q); the margin floor comes back on each quotation (`margin_approval.floor_pct`).
7. `list_requirements`, `list_quotations`, `list_sales_orders` filter only `status`, `customer_id`, `q`: other filters (dates, money, source…) apply to loaded rows on the client (`components/sales/list-query.ts`). No `include_archived` on these lists, and requirements aren't an `ExportResource`, so ENQ-01 has no Archived view or Export.
8. ENQ-01 "Next follow-up" per row would need interactions per enquiry (N calls); the record shows it.
9. Previews in mock mode draw the document with F0 `DocumentPaper`; http mode shows the server's HTML (`lib/api/sales/documents.ts`). The print module owns the real templates; "Download" before a version exists prints from the browser.
10. Undo after send calls `POST /outbox/{id}/undo`; the quotation stays marked sent (no backward transition exists).
11. Disabled-action reasons and validation messages come from the logic layer in the server's words (English); the screen chrome is in the `sales` catalogue.
