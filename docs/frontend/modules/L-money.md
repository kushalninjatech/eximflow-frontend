# L — Money (module spec)

*2 Dec 2026. Build checklist for screen group L (SCREEN_INVENTORY §L). Plan: FRONTEND_PLAN §3.5 (money display),
§5 (patterns), §6 (AI), §7 (global), §12 (done). Data: `lib/api/{payments,invoices,receipts}`; FX rates are owned by
Settings (`lib/api/fx-rates`, fe/setup) and consumed here. i18n namespace: `money`.*

## Ground rules for every money screen

- **Amounts are decimal strings + ISO code**, never floats. Totals and conversions use `lib/api/payments/decimal.ts`
  (exact BigInt arithmetic, ISO 4217 minor units, half-up rounding once). Display only through `lib/format.ts`
  (`formatMoney(..., { display: "code" })` in finance tables, `negative: "parens"` in finance tables).
- **Base-currency equivalents** always carry their rate and date (`formatBaseEquivalent`), taken from the data
  (`fx_rate` + `fx_rate_date` on payments and allocations, `rates[]` on the ageing report). The UI never converts
  silently; if a rate is missing the base figure reads "Not stated" and the missing pair is named
  (`AgeingReport.missing_rates`).
- **Never sum across currencies.** Lists show one total per currency (`totals[]`, `CurrencyAmount[]`); a single
  base total is shown only when the API gives one (`AgeingReport.base`).
- **Hidden amounts.** Every read carries `amounts_visible`. When false (trade roles without `finance:read`) amounts
  are `null`: show "Hidden for your role" with the lock icon (`common.values.hiddenForRole`), never "0".
- **Permissions.** Reads: `finance:read` or `trade:read` for status views (summary, invoice list/record, ageing,
  reminders list, realisation, incentives); `finance:read` for payments, notes, IRMs, e-BRCs, FX.
  Writes: `finance:write` (create/edit/finalize/cancel invoices, notes, record/allocate/undo payments, statements,
  draft reminders, FX rates, realisation stages, IRMs, incentives). Viewer and trade roles see no write actions.
- **Approvals.** Nothing in this module sends, files or pays by itself. Reminders are drafted into Approvals
  (`POST /invoices/{id}/reminders` → `approval_id`); bank-advice reading only *suggests* a payment.
- **Versions.** Every write to a versioned record sends `If-Match: W/"<version>"`; 412 opens the conflict dialog
  (DiffView, "Keep mine" / "Take theirs"). Allocation undo uses the **payment's** ETag.
- **Live updates.** `lib/api/payments/stream.ts` registers: `invoice.*`, `invoice_note.*` → invoices + payments
  (summary, ageing) + reminders; `payment.*` → payments + invoices + realisations; FX changes → payments (ageing).
- **Phase mix.** C5: PAY-01, INV-01…03, RCP-01…03, AGE-01, REM-01, FX-01. P1 (endpoints not in openapi.json yet,
  served by the mock adapter, marked `// MOCK:`): FX-02, CST-01, CST-02, MRG-01.

## Data map

| Domain module | Operations (operationId · method path) |
|---|---|
| `lib/api/payments` | `payments_summary` GET /payments/summary · `payments_ageing` GET /payments/ageing · `get_payment_settings` GET /payments/settings · `update_payment_settings` PUT /payments/settings · MOCK `/fx-contracts` CRUD + `/utilise` `/rollover` `/cancel` · MOCK `/vendor-bills` CRUD + `/allocations` · MOCK `GET /shipments/{id}/margin` |
| `lib/api/invoices` | `list_invoices` GET /invoices (page or board by `group_by`) · `create_invoice` POST /invoices · `get_invoice` GET /invoices/{invoice_id} · `update_invoice` PATCH · `finalize_invoice` POST …/finalize · `transition_invoice` POST …/transitions · `list_invoice_notes` GET …/notes · `create_invoice_note` POST …/notes · `update_invoice_note` PATCH …/notes/{note_id} · `draft_reminder` POST …/reminders · `list_reminders` GET /reminders |
| `lib/api/receipts` | `list_payments` GET /payments · `record_payment` POST /payments · `get_payment` GET /payments/{payment_id} · `payment_suggestions` GET …/suggestions · `allocate_payment` POST …/allocate · `undo_allocation` DELETE …/allocations/{allocation_id} · `import_statement` POST /payments/statements · `suggest_payment` POST /inbox/messages/{message_id}/suggest-payment (AI twin) |
| `lib/api/fx-rates` (Settings) | `list_fx_rates` · `record_fx_rate` · `update_fx_rate` · `archive_fx_rate` |

---

## PAY-01 Payments overview — Page `/payments` (C5, rework)

**Purpose.** One look at cash: what is owed, what is late, what came in and isn't matched, what is still to be
realised and claimed.

**Layout.** Page header "Payments" + subtitle; primary action **Record payment** (RCP-02), secondary **Upload
statement**, more menu (Export). KPI row (4 stat tiles): *Overdue* (per currency, `overdue[]`), *Money in motion*
(`money_in_motion[]`), *Unmatched receipts* (`unallocated_payments[]` → RCP-01 filtered), *Incentives due*
(`incentives_due[]`, `incentives_blocked` as a warn chip → INC-01). Ageing strip (5 buckets from `ageing[]`,
click → INV-01 filtered by bucket). Two-column below at ≥ wide: *Due this week* (REM-01 rows, `due_within_days=7`)
and *Recent receipts* (RCP-01 first 6). Right rail: *Realisation open* (`realisation_open`, pack-driven label) and
*Reminders waiting for you* (`reminders_waiting` → Approvals).

**Data.** `usePaymentsSummary()` (`payments_summary`), `useReminderList({ due_within_days: 7 })`,
`useReceiptList({ limit: 6 })`. View model: `tileLines(amounts)` in `lib/api/payments/logic.ts` (per-currency
lines sorted by amount, hidden-for-role aware).

**Interactions.** Tile click navigates with filters in the URL. Record payment opens RCP-02 drawer.
Keyboard: `N` record payment, `U` upload statement.

**States.** Skeleton tiles + strip; empty (no invoices yet): one line + "Create an invoice from a shipment";
hidden amounts; error with retry; offline banner.

**Roles.** Trade roles see counts, not amounts. Record/upload need `finance:write`.

**AI twin.** "Waiting for you" chip counts drafted reminders (collections desk). AI off → chip hidden, reminders
drafted by hand on REM-01.

**Global.** Currencies from data; realisation/incentive tiles appear only when the home pack has a realisation
scheme / incentive programmes (`useCountryPack(home).realisation`, `.programmes`).

**Acceptance.** Tiles match fixtures per currency; bucket click filters INV-01; viewer sees "Hidden for your role";
phone: tiles stack 2×2, lists become cards.

## INV-01 Invoices — Page `/payments/invoices` (C5, rework)

**Purpose.** All receivable invoices with status, due date and what is still owed.

**Layout.** List page pattern (§5.1). Views: Table · Board (group by `bucket` or `customer`). Quick filters:
Overdue, Due this week, Drafts, Partially paid. Filter builder: status (multi), customer, shipment, bucket.
Search (`q`: ref, PI number, buyer reference). Columns: Ref (mono chip, pinned), Customer (party chip),
Kind, Issue date, Due (countdown tone), Total, Outstanding, Status pill, Bucket. Footer: totals per currency.

**Data.** `useInvoiceList(query)` (infinite, `list_invoices` without `group_by`), `useInvoiceBoard(query)`
(`group_by=bucket|customer`, `show_empty`), each group with `totals[]` and `payment_pattern`.

**Interactions.** Row → INV-02. Bulk: export, draft reminders (one approval per invoice). Board: read-only
grouping (no drag; status follows money). Group header shows the buyer's pattern ("usually pays 4 days late").

**States.** Loading skeleton rows; empty: "Invoices appear here once a shipment is invoiced" + New invoice;
filtered-empty; hidden amounts.

**Roles.** New invoice: `finance:write`.

**Global.** Currency per invoice; no INR assumptions; due dates in the workspace time zone.

**Acceptance.** Filter by bucket from PAY-01; board totals per currency; cursor paging loads more; phone cards.

## INV-02 Invoice record — Page `/payments/invoices/[id]` (C5, new)

**Purpose.** The financial invoice: what was billed, what changed (notes), what was received, what's left.

**Layout.** Record page (§5.2). Header: ref chip (or "Draft"), customer chip, status pill, kind, key facts
(Total, Adjusted total, Settled, Outstanding, Due date with countdown, Terms). Primary action by state:
draft → **Finalise invoice**; open/partially paid → **Record payment** (prefilled); settled → none.
Secondary: Credit note, Debit note (INV-03), Draft reminder, Cancel (with reason), Print/PDF (U print layout).
Tabs: Overview · Payments (allocations, reversed ones struck through with reason) · Notes · Reminders ·
Files · History. Right rail: Realisation for this invoice (if pack has a scheme), payment pattern, related
(sales order, shipment).

**Data.** `useInvoice(id)` (`get_invoice` → `InvoiceDetail` with allocations, adjustments, reminders,
payment_pattern), `useInvoiceNotes(id)`, `useUpdateInvoice`, `useFinalizeInvoice`, `useCancelInvoice`,
`useDraftReminder`. Logic: `balanceOf()`, `invoiceActions()` (which actions are allowed and why not),
`invoiceTone()`.

**Rules (mirrored in mock + guards).** Draft: editable (amount, issue/due date, terms days, buyer ref, notes,
shipment); due ≥ issue; amount within the order. Finalise: numbers and locks it (status → open). Issued
invoices are locked (409 `invoice_locked`) — corrections are notes. Cancel needs a reason and is refused while
allocations (`invoice_has_allocations`), live notes (`invoice_has_notes`) or IRM mappings
(`invoice_has_remittances`) point at it. Draft reminder refused when settled or not due.

**States.** Draft banner (editable inline); cancelled banner (read-only, reason); settled; hidden amounts;
412 conflict dialog; 409 copy from the server.

**Roles.** All writes `finance:write`; trade roles read status only.

**AI twin.** "Draft with AI" on draft invoices (fills buyer reference/notes from the PO email); reminder drafting
is the collections desk's job (feature `collections`).

**Global.** Tax fields come from the pack (PackForm, e.g. IN: LUT/IGST, GSTIN, HSN; EU: VAT reverse charge
note). Print in the buyer's template language.

**Acceptance.** Draft → finalise → partial receipt with bank charges → outstanding correct → credit note →
status moves to paid/credited correctly; cancel refused with allocations (server copy shown).

## INV-03 Credit or debit note — Dialog (C5, new)

**Purpose.** Correct an issued invoice: credit reduces, debit increases what the buyer owes.

**Layout.** Dialog: kind (segmented Credit / Debit), amount (invoice currency, minor-unit precise), tax part,
date (default today), reason (required). Live preview: Adjusted total and Outstanding after the note.
Edit an issued note (amount/tax/reason/date) or cancel it with a reason from the Notes tab.

**Data.** `useCreateInvoiceNote(invoiceId)`, `useUpdateInvoiceNote(invoiceId)`; `noteProblem()` validates
before submit (credit ≤ outstanding, tax ≤ amount, precision, result ≥ settled).

**Rules.** Not on drafts (`invoice_is_draft`) or cancelled invoices. Credit beyond outstanding → refused
("a larger credit is a refund"). Changing a note moves the invoice by the difference; cancelling reverses it.

**Acceptance.** Preview equals server result; over-credit shows the server's message; cancel restores the
balance.

## RCP-01 Receipts — Page `/payments/receipts` (C5, new)

**Purpose.** Money received and how much of it is matched to invoices.

**Layout.** List page. Quick filters: Unmatched, Partly matched, Matched. Filter: payer. Columns: Value date,
Payer (chip or remitter text), Bank ref (mono), Amount, Bank charges, Base equivalent (rate + date), Matched,
Left, Status, Source (manual, advice email, upload, statement line). Footer: totals per currency.

**Data.** `useReceiptList({ status, payer_party_id })` (`list_payments`), `useReceipt(id)`.

**Interactions.** Row → drawer with allocations + **Match** (RCP-03). Header: Record payment, Upload statement
(CSV / MT940 → `import_statement`, result shows created, duplicates skipped, issues per line).

**States.** Empty; statement import result with issues; hidden for trade roles (page needs `finance:read`).

**Acceptance.** Upload a statement → new receipts appear, duplicates counted; unmatched filter.

## RCP-02 Record receipt — Dialog/drawer (C5, rework)

**Purpose.** Record money received as the bank reported it.

**Fields.** Value date, receiving bank account (the workspace's accounts in that currency), payer (party
picker) or remitter text, amount + currency, foreign bank charges deducted, conversion (converted amount,
currency, rate, rate date — all four or none), bank reference, IRM/FIRA or advice reference (pack label).

**Data.** `useRecordReceipt()` (`record_payment`, Idempotency-Key). Logic: `receiptProblem()` (FX completeness
and consistency: converted = amount × rate rounded once, ± one minor unit; different currencies; precision),
`suggestConverted()`.

**Rules.** Duplicate (same bank ref, amount, value date) → 409 `duplicate_payment`. The tenant's auto-apply
threshold may match it at once (method `auto`), shown as "Matched for you" with Undo.

**AI twin.** From an inbox bank advice: `suggest_payment` pre-fills this form with evidence quotes per field and
invoice candidates; the person saves (feature `smart_inbox`). AI off → the manual form.

**Acceptance.** FX mismatch shows inline error before submit; duplicate message from the server; auto-applied
receipt shows its allocation.

## RCP-03 Allocate receipt — Dialog (C5, new)

**Purpose.** Split a receipt across a customer's open invoices (and advances), with bank-charge shortfalls and
short-payment reasons.

**Layout.** Two panes: left, suggestions (`payment_suggestions`: kind label, confidence, reasons, warnings,
"auto-apply eligible"); right, the allocation grid (invoice, outstanding, amount from this payment, invoice
amount after FX, bank charges, remaining). Running bar: payment left → 0. Apply suggestion fills the grid.

**Data.** `usePaymentSuggestions(id)`, `useAllocatePayment(id)` (If-Match payment version),
`useUndoAllocation(id)` (reason). Logic: `planAllocation()` validates every line exactly like the server (open
invoice, one line per invoice, sum ≤ left, FX rate needed when currencies differ, charges within the band:
min(outstanding × tolerance %, cap per currency), invoice amount + charges ≤ outstanding).

**Rules.** Nothing left → 409 `nothing_left`. Undo refused once a later realisation step exists
(`realisation_in_progress`). Allocation starts the realisation record when the pack has a scheme.

**Acceptance.** Exact, bank-charges, partial, multi-invoice and overpayment suggestions; undo restores invoice
and payment balances; realisation cancelled on undo.

## AGE-01 Receivables ageing — Tab `/payments/ageing` (C5, rework)

**Purpose.** Who owes what and how late, in invoice currency and base currency; LC-secured vs unsecured.

**Layout.** Controls: group by (none / buyer), base currency (default the workspace's), rate source (manual,
bank, reference). Table: rows = buyers (or currencies), columns = Current · 1–30 · 31–60 · 61–90 · 90+ · Total ·
Secured · Unsecured; each cell FC per currency, base on the second line. Footer: rates used (pair, rate, date,
source, inverse marker); missing rates banner listing pairs + "Add rate" (FX-01).

**Data.** `useAgeing({ group_by, currency, rate_source })` (`payments_ageing`). Logic: `ageingRows(report)` (rows ×
buckets, base line, percent of total per bucket for the bar).

**Acceptance.** Fixtures in USD, EUR, AED, GBP sum correctly per currency; base line equals Σ(currency total ×
rate) rounded once; missing rate leaves base null and shows the banner.

## REM-01 Reminders — Tab `/payments/reminders` (C5, rework)

**Purpose.** Due and overdue invoices, the next reminder for each, and the history.

**Layout.** Rows: invoice, customer, days overdue (or due in), last reminder (tone + date + approval status),
next tone ("Friendly", "Firm", "Final"), reminders count. Action: **Draft reminder** (goes to Approvals);
disabled with reason when not due yet or too soon after the last one.

**Data.** `useReminderList({ state, customer_id, due_within_days })` (`list_reminders`),
`useDraftReminder()` (`draft_reminder` → `ReminderOutcome { approval_id, reminder, route }`). Logic:
`planReminder()` (port of the backend ladder: courtesy ≤ 3 days before due, friendly 1–14, firm 15–44,
final 45+; one step firmer than the last; ≥ 7 days between overdue reminders; courtesy once).

**Rules.** Sending happens only when the approval is approved (Approvals screen); drafts never include bank
details.

**AI twin.** With `collections` on, the desk drafts reminders itself; this tab still drafts by hand.

**Acceptance.** Draft creates an approval and shows "Waiting for approval"; second draft too soon is refused.

## FX-01 Exchange rates — Page `/settings/fx-rates` (C5, new)

Owned by Settings (fe/setup, `lib/api/fx-rates`). Money screens link to it from missing-rate banners and read
rates through `useFxRates`. Rules relevant here: a rate used by an allocation can't be changed or archived
(409 `fx_rate_in_use`); one rate per pair, day and source.

## FX-02 Forward contracts — Page `/payments/forwards` (P1, new · MOCK endpoints)

**Purpose.** Register forward cover; utilise it against receipts; roll over or cancel; see gain/loss vs spot.

**Layout.** List: contract no. (mono), bank, pair (e.g. USD→INR), booked amount, forward rate, maturity
(countdown), utilised, balance, status (booked, partly utilised, utilised, rolled over, cancelled, expired),
gain/loss in base. Record page drawer: utilisations (receipt, amount, spot rate on the day, gain/loss),
roll-over history.

**Data.** `useForwardContracts()`, `useBookForward()`, `useUtiliseForward()`, `useRolloverForward()`,
`useCancelForward()` — `// MOCK: /fx-contracts…` (API_PLAN §11 row "new"). Logic: `forwardStatus()`,
`forwardGainLoss()` (Σ amount × (forward − spot), base minor units), `forwardUtiliseProblem()`, `forwardRolloverProblem()`, `forwardCancelProblem()` guards (no utilising
beyond balance, after maturity, or a cancelled contract; roll-over only of an open contract to a later date).

**Acceptance.** Utilise 40 000 of 100 000 → balance 60 000; gain/loss sign right; roll-over creates a new
maturity and keeps history.

## CST-01 Costs and vendor bills — Page `/payments/costs` (P1, new · MOCK endpoints)

**Purpose.** What we owe forwarders, customs brokers, transporters, inspectors and banks, allocated to shipments.

**Layout.** List: bill no., vendor chip, category, bill date, due, amount (+ tax), allocated to shipments, payable
status (unpaid, part paid, paid, disputed). Filters: vendor, category, shipment, status.

**Data.** `useVendorBills(query)`, `useVendorBill(id)` — `// MOCK: GET/POST /vendor-bills`, `PATCH/DELETE
/vendor-bills/{id}`, `POST /vendor-bills/{id}/allocations`.

## CST-02 Vendor bill — Dialog (P1, new · MOCK)

Fields: vendor, bill no. (unique per vendor), date, due, currency, charge lines (category, description, amount,
tax), allocation to shipments (amount per shipment or split by containers/value). Logic: `vendorBillTotals()`,
`vendorBillProblem()` (allocations must equal the bill total exactly; no negative lines; duplicate bill no. per
vendor → 409). Archive with allocations to closed shipments → 409 listing dependents.

## MRG-01 Shipment margin — Panel `/shipments/[id]/money` (P1, new · MOCK endpoint)

**Purpose.** Costed (cost sheet) vs actual (vendor bills, bank charges, FX, incentives) per shipment.

**Layout.** Panel inside the shipment Money tab (owned by shipments; this module provides the data + panel
component). Rows: revenue, product cost, freight, CHA/THC, inland, insurance, bank charges, FX gain/loss,
incentives; columns costed / actual / variance; margin % both ways.

**Data.** `useShipmentMargin(shipmentId)` — `// MOCK: GET /shipments/{id}/margin`. Logic: `marginVariance()`.
Cost-hidden roles (no `finance:read`) see "Hidden for your role".

## Phone and responsive notes (all L screens)

Phone: lists become cards (ref, party, amount, status, due countdown); dialogs become full-screen sheets with
sticky bottom actions; the allocation grid becomes a stacked list per invoice with a sticky "left to match" bar.
Tablet 768: compact shell; 1024: right rail collapsible. TV: max content width, tabular figures stay aligned.

## Test plan (stage 2)

Unit (done in stage 1): decimal, invoice balance and guards, notes, receipts FX, allocation plan, suggestions,
ageing matrix, reminder ladder, forward/vendor bill/margin logic, mock adapters for every operation.
E2E (`tests/e2e/money.spec.ts`): invoice → finalise → partial receipt with bank charges → allocate → ageing
correct in FC and base; credit note; undo allocation; reminder drafted into Approvals; viewer sees hidden
amounts; phone layout; keyboard path for Record payment; axe.

## Stage-1 data layer (done) — where things are

| Need | Module |
|---|---|
| Exact decimals, ISO minor units, conversion | `lib/api/payments/decimal.ts` (`add`, `sum`, `roundMoney`, `fitsMinorUnit`, `convert`, `convertBack`) |
| Date-only arithmetic | `lib/api/payments/dates.ts` |
| Backend copy for every refusal (also `money.rules.*` in the catalogue) | `lib/api/payments/copy.ts`, `moneyCopy(key, params)` |
| Buckets, FX choice, charges band, ageing report, tiles, forwards, vendor bills, margin | `lib/api/payments/logic.ts` |
| Invoice balance, actions, note checks, reminder ladder, pattern | `lib/api/invoices/logic.ts` |
| Receipt checks, allocation plan, suggestions, statement CSV | `lib/api/receipts/logic.ts` |
| Hooks | `lib/api/{payments,invoices,receipts}/hooks.ts` (re-exported from each `index.ts`) |
| Mock database (shared, seeded from the mock's own operations) | `lib/api/payments/mock/` (`resetAllMoneyMocks()` in tests) |
| Live-update rules | `lib/api/payments/stream.ts` (`registerMoneyStream`, `moneyKeysFor`) |
| Directory reads for forms (customers, vendors, orders, shipments, bank accounts) | `lib/api/payments/directory.ts` |

## Stage-2 screens (built) — where things are

| Id | Route | Component |
|---|---|---|
| PAY-01 | `/payments` | `components/money/overview/overview-screen.tsx` (KPI tiles per currency, ageing strip → INV-01 by bucket, due this week, recent receipts, still-to-do rail; `N` record payment, `U` upload statement) |
| INV-01 | `/payments/invoices` | `components/money/invoices/invoices-screen.tsx` (table + board by age/customer, quick filters, bulk "Draft reminders", export, `C` new invoice → `invoice-create.tsx`) |
| INV-02 | `/payments/invoices/[id]` | `components/money/invoices/invoice-screen.tsx` (draft inline edit with conflict dialog, finalise, record payment `P` → match, notes, reminders, files, history, rail: deadline, related, buyer pattern, realisation) |
| INV-03 | dialog | `components/money/invoices/note-dialog.tsx` (credit/debit, edit, cancel; live preview) |
| RCP-01 | `/payments/receipts` | `components/money/receipts/receipts-screen.tsx` + `receipt-drawer.tsx` (`?id=` opens a receipt) |
| RCP-02 | drawer | `components/money/receipts/record-receipt.tsx` (FX checks, auto-match toast with Undo; AI twin `?advice=<message_id>` reads a bank advice when `smart_inbox` is on) |
| RCP-03 | dialog | `components/money/receipts/allocate-dialog.tsx` (suggestions, lines with bank charges, running "left" bar) |
| — | dialog | `components/money/receipts/statement-dialog.tsx` (CSV/MT940 upload, per-line issues) |
| AGE-01 | `/payments/ageing` | `components/money/ageing/ageing-screen.tsx` (buyer/currency, base currency, rate source in the URL; missing-rate banner → `/settings/fx-rates`) |
| REM-01 | `/payments/reminders` | `components/money/reminders/reminders-screen.tsx` (+ `settings-dialog.tsx`: reminder spacing, auto-match threshold, charges tolerance) |
| FX-02 | `/payments/forwards` | `components/money/forwards/forwards-screen.tsx` (book, utilise, roll over, cancel) |
| CST-01/02 | `/payments/costs` | `components/money/costs/costs-screen.tsx`, `vendor-bill-dialog.tsx` |
| MRG-01 | `/payments/margin?shipment=<id>` | `components/money/margin/margin-screen.tsx` (`ShipmentMarginPanel`; the shipment's Money tab links here by URL) |

Shared: `components/money/shared.tsx` (access, workspace day, home pack, `Amount`/`TableMoney`, section tabs, padded
`Dialog`/`Drawer`, `useUrlFlag`/`useSetParams`). Directory reads for forms: `lib/api/payments/directory.ts`.

**Completion audit (2 Dec).** Tables fit their box from 768 to 2560: `useFittedColumns(columns, drop)` (shared.tsx) narrows
the flexible columns by up to 15% first, then hides the listed least-important ones, then narrows the rest by up to a
quarter; reference chips keep their width and a hidden column can still be shown from the column picker. Ageing shows
cards below 1024 and, when buckets and the secured split don't both fit, a *Show: Days late / Secured or not* switch
(`?cols=security`). Margin lines become cards on phones. Vendor bill allocation and margin percentages go through
`lib/format`. E2E: `tests/e2e/money.spec.ts` (C5 flows) and `tests/e2e/money-more.spec.ts` (P1 screens, settings, AI
off, read-only role, missing record, tablet/laptop table fit, ageing switch).

