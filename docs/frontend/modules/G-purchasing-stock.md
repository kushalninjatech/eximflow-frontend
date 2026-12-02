# G — Purchasing and stock (PO-01…PO-05, GRN-01, STK-01…03, QC-01, QC-02, RFQ-01)

*2 Dec 2026. Module spec and build checklist for stage 2 (screens). Plan: [FRONTEND_PLAN.md](../../FRONTEND_PLAN.md) §5 (§5.6 GridEditor, §5.7 document surfaces), §6.4 (approvals), §7, §10; rules: [PARALLEL_BUILD.md](../../build/PARALLEL_BUILD.md). Owner: `fe/products` (i18n namespace `purchasing`).*

## Where things are

| What | Where |
|---|---|
| Data layer (done, stage 1) | `lib/api/purchasing/` (purchase orders, supplier advances), `lib/api/stock/` (warehouses, goods receipts, lots, allocations, inspections) |
| Hooks | `lib/api/purchasing/hooks.ts`, `lib/api/stock/hooks.ts` |
| Pure logic | `lib/api/purchasing/logic.ts` (status machine, edit guards, exact order arithmetic, PO grid, advances), `lib/api/stock/logic.ts` (receipt checks and progress, availability, FEFO, stock summary, CoA verdict) |
| Messages | `messages/en/purchasing.json` (`status.*`, `actions.*`, `receipt.*`, `qc.*`, `expiry.*`, `payment.*`, `movement.*`, `coa.*`, `inspection.*`, `guards.*`, `errors.<code>`) |
| Screens (stage 2) | `app/(app)/purchasing/**`, `app/(app)/stock/**`, `app/(focus)/purchasing/orders/[id]/preview`, `app/(focus)/stock/lots/[id]/coa`, `components/purchasing/**`, `components/stock/**` |
| E2E (stage 2) | `tests/e2e/purchasing.spec.ts` |

Issue codes render as `t("errors." + code, params)` on `field` (dot path); the API's 422s arrive as `ApiError.fieldErrors` with the same keys.

## Navigation and routes

Sidebar group **Buy**: Purchase orders · Stock (P1) (SCOPE §6).

| Route | Screen |
|---|---|
| `/purchasing/orders` | PO-01 (Table · Board) |
| `/purchasing/orders/[id]` | PO-02 (tabs: Lines · Receipts · Bills · Documents · Advances · History) |
| `(focus)` `/purchasing/orders/[id]/preview` | PO-03 |
| `/stock` | STK-01 |
| `/stock/lots/[id]` | STK-02 |
| `(focus)` `/stock/lots/[id]/coa` | QC-02 |
| `/purchasing/rfqs` | RFQ-01 (P2; mock data layer `lib/api/purchasing/rfq.ts`) |
| `/purchasing/receipts` | GRN-01 receipts list |

## Roles

| Need | Permission | Notes |
|---|---|---|
| See POs, receipts, stock | `trade:read` | |
| Create/edit/move POs, receive, reserve, inspect | `trade:write` | |
| See PO amounts | `finance:read` or `trade:write` | otherwise every amount is `null` and shows "Hidden for your role" with a lock (`costs_visible: false`); advances answer 403 `costs_hidden` |
| Request or record an advance | `trade:write` or `finance:write` | |
| Approve an advance | `approvals:decide` | through Approvals; inline on PO-02 for those who may |
| Mark an advance paid | `finance:write` | |
| Restore an archived draft | `records:archived` | |

`purchaseOrderGuards(po, perms)` decides what PO-02 offers.

---

## PO-01 Purchase orders (Page, C1)

**Layout.** List page. Header: title, count, tabs **Table · Board**, primary **New purchase order**, more (Export, Archived). Filters: status (multi), supplier, linked sales order, search (ref, supplier, line text). Table: Ref (mono, pinned), Supplier (chip + flag), Status pill, Linked SO (chip), Order date, Cargo ready (countdown tone `cargoReadyTone`: ≤ 7 days warn, overdue block), Acknowledged (check), Total (tabular, currency muted; "Hidden for your role" when `costsHidden`), "Prices missing" warn tag when `pricingIncomplete`. Board: by **status** (8 columns in table order) or **supplier**; column header counts + per-currency totals (`totals`, never summed across currencies). Drag between status columns only where `canTransition`; illegal drops shake and say why (`errors.bad_transition`); dropping on Cancelled asks for the reason. Phone: cards; board becomes a status segmented list.

**Data.** `list_purchase_orders` `GET /orders/purchase-orders` (`status[]`, `supplier_id`, `sales_order_id`, `q`, `group_by=stage|supplier`, `show_empty`) → `usePurchaseOrders`, `usePurchaseOrderBoard`; row view model `toPurchaseOrderRow(po, today)`; board drag → `useTransitionPurchaseOrder(id, boardQuery)` (optimistic card move via `moveOnBoard`, rollback toast on 409).

**Create.** Large record → page-style create (plan §5.3) at `/purchasing/orders/new`: supplier (PartyPicker, suppliers), currency, Incoterm + place, payment terms, cargo-ready date, lines grid (as PO-02), freight / insurance / discount per Incoterm rules (`chargeRules`: fields hidden when forbidden, required marker when required). `create_purchase_order` → `useCreatePurchaseOrder()`. From a sales order (SO-07, Sales module) the split endpoint `create_purchase_orders` creates one PO per supplier — Sales owns that dialog; this module's list just shows the results.

**Acceptance.** Board shows Issued with 2 cards and "9,533,250.00 INR"; a viewer sees the board without totals and "Hidden for your role" on cards; dragging a Ready card to Draft shakes with the reason.

## PO-02 Purchase order record (Page, C1)

**Header.** Ref chip, supplier chip (flag, "outside" icon), status pill, linked SO chip, key facts (order date, cargo ready countdown, acknowledged on, total). Primary action from `nextActions(status)`: Draft → **Issue to supplier** (pre-flight `issueWarnings`: missing prices / cargo-ready date shown in the confirm), Issued → **Record acknowledgement** (PO-04), Acknowledged → **Mark in production**, In production → **Mark cargo ready**, Ready → **Mark dispatched**, Dispatched → **Close order**. Secondary: the other allowed moves; **Cancel order** with a required reason (W-04). More: Preview / Download / Send (PO-03), Archive (drafts only; issued → "Cancel it with a reason instead"), Restore, History, Copy link.

**Lines tab (GridEditor).** Columns: #, Product (picker; SO-linked lines show the SO line chip), Description, Quantity, Unit, Packing (text, suggestions from the product's packings), Unit price (4 dp), Discount %, Line total (computed). Editable only while Draft (`canEditLines`). Rows ↔ API with `toPoGridRows` / `toPoLinesIn`; per-cell `validatePoGrid(rows, currency)`; running total bar `runningTotals(rows, header)` shows subtotal, discount, goods, freight, insurance (+ insured value when from a rate), total — or "Still missing: price on line 1, freight" while incomplete. Save → `useUpdatePurchaseOrder(id)` `{ lines }` with If-Match; 412 → W-05. Header terms (freight, insurance amount or rate + cover, discount % or amount) follow the Incoterm rules live; contradictions show the pricing code on the field (e.g. `freight_not_allowed`).

**Receipts tab.** `receiptProgress(po.lines, receipts)` per line: ordered / received / accepted / rejected / outstanding with a state pill (Not received · Part received · Received · Received over order); receipts list (`useGoodsReceipts({ purchase_order_id })`) with ref, date, warehouse, lines, status; **Receive goods** opens GRN-01 prefilled by `receiptDraft(progress)`.

**Advances tab (PO-05).** Payments list with status pills (`payment.*`), approval link, reference; total advanced (`advancesTotal`) vs order total.

**Bills tab.** Vendor bills (CST-01/02, Money module) filtered to this PO; read-only link-out. **Documents tab.** Generated SUPPLIER_PO versions (`PurchaseOrderDetail.document`) and files (W-07).

**Data.** `get_purchase_order`, `update_purchase_order`, `transition_purchase_order`, `delete_purchase_order`, `restore_purchase_order` → `usePurchaseOrder`, `useUpdatePurchaseOrder`, `useAcknowledgePurchaseOrder`, `useTransitionPurchaseOrder`, `useArchivePurchaseOrder`, `useRestorePurchaseOrder`.

**States.** Closed/cancelled read-only with the reason; archived banner; cost-hidden (amount cells and totals show the lock text; grid price column hidden); pricing incomplete warn strip; conflict 412; loading skeleton matching header + grid.

**AI twin.** "Draft from sales order with AI" (fills supplier, lines and dates from the SO and the product's preferred supplier; ghost values, accept per field) — F7's `/ai/drafts`, MOCK until it ships. "Read supplier's confirmation with AI" on PO-04 (below).

**Acceptance.**
1. PO-26-0039 (draft, towels, no price) shows "Still missing: price on line 1"; entering 71.50 updates the running total to 1,716,000.00 INR before saving.
2. On PO-26-0032 (issued) editing payment terms is not offered; recording acknowledgement moves it to Acknowledged.
3. Cancelling without a reason is impossible; with one, the reason shows under the status.
4. Archive on an issued PO isn't offered; on a draft it is.

## PO-03 Purchase order preview (Focus, C1)

Split view (plan §5.7): left a short form (template, doc date, AI assist toggle), right the live preview from `preview_document` `POST /documents/generate/preview` `{ type: "SUPPLIER_PO", purchase_order_id }`; **Generate** → `generate_document` `POST /documents/generate` (versions on the Documents tab; HTML via `generated_document_html`). **Download PDF**. **Send to supplier** opens the message composer (`send_message` `POST /messages`, subject `purchase_order`, recipients from the supplier's contacts) — sending goes through the outbox with an undo window and counts as the person's approval; never automatic. The print layout belongs to U (fe/print); the composer to N (messages). This module hosts the route and wires the three calls.

## PO-04 Record acknowledgement (Dialog, C1)

Fields: supplier confirmed date (`acknowledged_on`, ≤ today), cargo-ready date, note. `useAcknowledgePurchaseOrder(id).acknowledge({ acknowledged_on, cargo_ready_date, version })` → `PATCH` operational fields; on an Issued order the status moves to Acknowledged (optimistic). Allowed while Issued … Ready (`ACKNOWLEDGEABLE`), else 409 `ack_status`.

**AI twin.** "Read from the supplier's email or PI with AI": pick a message or file; extraction (`extract_document`) proposes dates with evidence; the person accepts.

## PO-05 Record advance to supplier (Dialog, P1)

Two paths, one dialog (segmented): **Request payment** (amount, date wanted, note → status *Waiting for approval*, an approval appears in Approvals; nothing is paid until someone with `approvals:decide` approves and finance marks it paid with the bank reference) and **Record a payment made** (amount, paid on ≤ today, bank reference → *Recorded*). Checks `advanceIssue(d, order, alreadyCounted)`: amount > 0 in the order's currency and minor units, not above what's left (`advance_exceeds_total`), paid-on and reference together. Hooks `useSupplierPayments`, `useCreateSupplierPayment`, `useDecideSupplierPayment` (inline approve/reject for approvers; reject needs a reason), `useMarkSupplierPaymentPaid`, `useCancelSupplierPayment`. **MOCK: `/outgoing-payments` not in openapi.json; decisions go through the real `approve` / `reject` operations on the payment's `approval_id`.**

## GRN-01 Goods receipt (Dialog, P1)

Opened from PO-02 (Receive goods) or STK-01. Fields: warehouse (`useWarehouses`; warehouse or factory stuffing), received on (≤ today), notes; per line: received, accepted, rejected (+ reason when > 0), lot no. (default `defaultLotNo(ref, n)`), batch no., mfg date, expiry date. `checkReceiptLine(line, { ordered, acceptedSoFar })` per row: accepted + rejected = received, over-receipt beyond 5 % (`OVER_RECEIPT_TOLERANCE_PCT`) refused with what's left. Post → `useCreateGoodsReceipt()`; accepted quantities become lots **waiting for QC**. Reverse (with reason) from the receipt view → `useReverseGoodsReceipt(id)`; blocked (409 `has_dependents`) while its lots are reserved or used. Only against Issued … Dispatched orders (`po_not_receivable`). **MOCK: `/goods-receipts`, `/goods-receipts/{id}`, `/goods-receipts/{id}/reverse`, `/warehouses`.**

## STK-01 Stock (Page, P1)

By product (`useStock`, `stockByProduct`): SKU, product, on hand, reserved, free (tabular + unit), lots, earliest expiry (tone via `expiryState`: expired block, ≤ 90 days warn), expired qty, waiting-for-QC qty, warehouses. Toggle **By lot** (`useLots`): lot no., product, warehouse, on hand / reserved / free, mfg, expiry, QC pill (`qc.*`), receipt ref. Filters: warehouse, QC status, expiring within N days, search. Actions: Receive goods (pick a PO), Add opening stock (`useCreateLot`), Export. **MOCK: `/stock`, `/lots`.**

## STK-02 Lot record (Page, P1)

Header: lot no. (mono), product chip, warehouse, QC pill, expiry countdown, quantities (on hand / reserved / free). Tabs: **Movements** (receipt, reservation, release, dispatch, reversal, QC changes; signed quantities) · **Allocations** (subject chip, quantity, when; Release) · **QC** (inspections for the lot; QC status changes; `qcChangeIssue` refuses failing/holding a reserved lot) · **CoA** (results per spec parameter → QC-02) · Files. `useLot`, `useUpdateLot` (optimistic), `useDeallocateLot`, `useInspections(lotId)`.

## STK-03 Allocate stock (Dialog, P1)

Reserve lots to a sales order or shipment: subject picker, quantity, then **Suggest lots (FEFO)** → `suggestFefo(lots, productId, qty, today, warehouse?)` fills picks across lots (first expiry first) and shows any shortfall; the person can edit picks. Each pick → `useAllocateLot(lotId)`; refusals: `lot_not_released`, `lot_expired`, `insufficient_stock` (with free). **MOCK: `/lots/{id}/allocations`, `DELETE …/{alloc_id}`.**

## QC-01 Inspection record (Dialog, P1)

Agency, date (≤ today), lots (multi), result (Passed · Failed · Conditional), report upload (W-07), notes. Result sets each lot's QC (`qcFromInspection`: passed → Released, failed → Failed QC, conditional → On hold); refused while a lot is reserved and the result would fail/hold it. `useCreateInspection()` (optimistic on the lots). **MOCK: `/inspections`.**

## QC-02 Certificate of analysis (Focus, P1)

Left: spec vs results per parameter (`coaRows(specs, lot.results)`: limit, result, verdict pill Within spec · Out of spec · No result · Check by eye) with inline result entry (`useUpdateLot` `{ results }`). Right: CoA preview (document engine; CoA template owned by U). **Generate CoA** only when `canGenerate` (nothing fails or is missing). Specs come from PRD-03e (`useProductSpecs`).

## RFQ-01 Supplier RFQ and comparison (Page, P2)

Built ahead of phase (P2): list, compare quotes ranked by price and lead time, enter a quote, award, new RFQ. **MOCK: `/purchasing/rfqs`, `/purchasing/rfqs/{id}/quotes`, `/purchasing/rfqs/{id}/award` not in openapi.json** (`lib/api/purchasing/rfq.ts`).

---

## Global notes

Suppliers anywhere (fixtures: India, Türkiye, China); POs in INR, EUR, USD with ISO 4217 minor units from `lib/api/reference` currencies (JPY 0, KWD 3 handled by `priceOrder`); Incoterms 2020 charge rules; dates are dates (no time zone shifts on `order_date`, `cargo_ready_date`); quantities always carry a unit. Nothing says "India" in the UI; packs drive tax/registration fields elsewhere.

## Data layer summary (stage 1, built)

| Domain | Interface | Hooks |
|---|---|---|
| Purchase orders + advances | `PurchasingApi` (`httpPurchasingApi` on `/orders/purchase-orders`; `mockPurchasingApi`) | `usePurchaseOrders`, `usePurchaseOrderBoard`, `usePurchaseOrder`, `useCreatePurchaseOrder`, `useUpdatePurchaseOrder`, `useAcknowledgePurchaseOrder`, `useTransitionPurchaseOrder`, `useArchivePurchaseOrder`, `useRestorePurchaseOrder`, `useSupplierPayments`, `useCreateSupplierPayment`, `useDecideSupplierPayment`, `useMarkSupplierPaymentPaid`, `useCancelSupplierPayment` |
| Stock | `StockApi` (`httpStockApi`, all MOCK paths; `mockStockApi`) | `useWarehouses`, `useGoodsReceipts`, `useGoodsReceipt`, `useCreateGoodsReceipt`, `useUpdateGoodsReceipt`, `useReverseGoodsReceipt`, `useStock`, `useLots`, `useLot`, `useCreateLot`, `useUpdateLot`, `useAllocateLot`, `useDeallocateLot`, `useInspections`, `useCreateInspection` |

Business rules enforced in mock mode (and mirrored by the pure logic): PO status table with a reason to cancel; lines/terms only on drafts, supplier dates while open, acknowledgement moves Issued → Acknowledged; drafts archive, others cancel (409 `not_a_draft`); supplier must be a supplier and products live; one currency; Incoterm freight/insurance rules; amounts rounded once to the currency's minor unit; costs hidden by role; ETag 412 / 428 on every versioned write; advances wait for approval; receipts only against open issued orders within tolerance; reversal blocked once stock is used; reservations only from released, unexpired, free stock.

**MOCK endpoints (not in openapi.json):** `GET/POST /outgoing-payments`, `GET/PATCH /outgoing-payments/{id}`, `POST /outgoing-payments/{id}/cancel`; `GET /warehouses`; `GET/POST /goods-receipts`, `GET/PATCH /goods-receipts/{id}`, `POST /goods-receipts/{id}/reverse`; `GET /stock`; `GET/POST /lots`, `GET/PATCH /lots/{id}`; `POST /lots/{id}/allocations`, `DELETE /lots/{id}/allocations/{alloc_id}`; `GET/POST /inspections`.

**Stream invalidation:** registered with `lib/api/stream/registry` at import (`registerPurchasingStream`, `registerStockStream`): `purchase_order.*`, `outgoing_payment.*`, approvals on supplier payments, `goods_receipt.*`, `lot.*`, `inspection.*`. Purchase-order keys live under the operations' `orders` domain but are narrowed to `["orders", "list_purchase_orders"]` / `["orders", "get_purchase_order"]` so sales lists don't refetch.

## Audit notes (2 Dec 2026)

- Mock parties: `partyById` (lib/api/products/parties.ts) falls back to the parties the shared PartyPicker offers in mock mode (`lib/api/reference` fixtures), so a supplier or buyer picked in a picker is accepted by the PO, price-list and approved-supplier mocks. `partyHasRole` checks either role.
- GridEditor: text typed into a picker cell resolves like pasted text (typing `CHM-IPA-99` then Tab fills description and unit).
- Board refusals read "A purchase order can't go from Ready to Draft."
- QC-02 shows one pane at a time (Results · Preview) below 1100 px.
