/**
 * Mock adapter for purchase orders with the backend's rules (purchase_order_service.py, order_states.py,
 * pricing.py): supplier must be a supplier, products live, one currency; drafts price as far as they can
 * (`pricing_status: incomplete` + what's missing); only drafts change lines and terms; supplier dates while open;
 * recording `acknowledged_on` on an issued order moves it to acknowledged; the status table with a reason to
 * cancel; archive drafts only (409 `not_a_draft`), restore for owners/admins; amounts hidden from roles that may
 * not see costs. Supplier advances (PO-05) wait for an approval unless recorded as already paid.
 */
import type { Dependent } from "@/lib/api/core/errors";
import { mockResponse } from "@/lib/api/core/mock";
import { toFixed, toPlain, tryDec } from "@/lib/api/products/decimal";
import { checkVersion, conflict, fieldError, forbidden, hasDependents, matchesQuery, mockCan, mockCostsVisible, newId, notFound, nowIso, pageOf, requirePermission, todayIso, unprocessable } from "@/lib/api/products/mock-kit";
import { mockProduct, registerProductDependents } from "@/lib/api/products/mock";
import { partyById, partyHasRole } from "@/lib/api/products/parties";
import { advanceIssue, advancesTotal, minorUnits, OPEN, priceOrder, STATUS_LABEL, totalsByCurrency, transitionIssue, updateIssue } from "./logic";
import { PO, purchaseOrderFixtures, type StoredPo, type StoredPoLine } from "./fixtures";
import type { PurchaseOrderBoardParams, PurchaseOrderListParams, PurchasingApi } from "./api";
import type { OutgoingPayment, PurchaseOrderDetail, PurchaseOrderLineIn, PurchaseOrderLineRead, PurchaseOrderRead, PurchaseOrderStatus } from "./types";

let orders: StoredPo[] = purchaseOrderFixtures();
let payments: OutgoingPayment[] = paymentFixtures();
let refSeq = 100;
const dependentProviders = new Set<(id: string) => Dependent[]>();

/** Generated SUPPLIER_PO documents per order (PO-03), newest version. */
const poDocuments = new Map<string, NonNullable<PurchaseOrderDetail["document"]>>();

/** Mock of `POST /documents/generate {type: SUPPLIER_PO}`: the next version of the order's document. */
export function generateMockPoDocument(poId: string): NonNullable<PurchaseOrderDetail["document"]> {
  const o = requireOrder(poId);
  const prev = poDocuments.get(poId);
  const doc = {
    created_at: nowIso(),
    doc_number: o.ref,
    document_id: prev?.document_id ?? newId(0x47),
    document_type_code: "SUPPLIER_PO" as const,
    document_version: (prev?.document_version ?? 0) + 1,
    generated_document_id: newId(0x48),
    status: "proposed" as const,
  };
  poDocuments.set(poId, doc);
  return doc;
}

export function resetPurchasingMock(): void {
  poDocuments.clear();
  orders = purchaseOrderFixtures();
  payments = paymentFixtures();
  refSeq = 100;
}

/** Other mocks (goods receipts) report what still uses a purchase order. */
export function registerPurchaseOrderDependents(fn: (id: string) => Dependent[]): () => void {
  dependentProviders.add(fn);
  return () => dependentProviders.delete(fn);
}

/** Read access for the stock mock (receipts are against PO lines). */
export function mockPurchaseOrder(id: string): StoredPo | undefined {
  const o = orders.find((x) => x.id === id);
  return o ? structuredClone(o) : undefined;
}

export function mockPurchaseOrders(): StoredPo[] {
  return structuredClone(orders);
}

registerProductDependents((productId) => {
  const refs = orders.filter((o) => !o.archived_at && OPEN.has(o.status) && o.lines.some((l) => l.product_id === productId)).map((o) => o.ref);
  return refs.length ? [{ subject_type: "purchase_order", label: "Open purchase orders", count: refs.length, refs }] : [];
});

function paymentFixtures(): OutgoingPayment[] {
  const fx = purchaseOrderFixtures();
  const pay = (n: number, poN: number, amount: string, status: OutgoingPayment["status"], o: Partial<OutgoingPayment> = {}): OutgoingPayment => {
    const p = fx[poN - 1];
    return {
      id: `00000043-0000-7000-8000-${n.toString(16).padStart(12, "0")}`,
      ref: `OP-26-${String(n).padStart(4, "0")}`,
      kind: "advance",
      purchase_order_id: p.id,
      purchase_order_ref: p.ref,
      supplier_id: p.supplier_id,
      supplier_name: partyById(p.supplier_id)?.name ?? "",
      amount,
      currency: p.currency,
      paid_on: null,
      reference: null,
      status,
      approval_id: status === "recorded" ? null : `0000a110-0000-7000-8000-${n.toString(16).padStart(12, "0")}`,
      requested_by: "Priya Raman",
      decided_by: null,
      decided_at: null,
      reason: null,
      notes: null,
      version: 1,
      created_at: fromNowDays(-n),
      updated_at: fromNowDays(-n),
      ...o,
    };
  };
  return [
    pay(1, 2, "4284000.00", "awaiting_approval", { notes: "50% advance per terms." }),
    pay(2, 5, "2480.40", "recorded", { paid_on: todayIsoOffset(-28), reference: "SWIFT MT103 TRK2611045" }),
    pay(3, 7, "4700000.00", "paid", { kind: "balance", paid_on: todayIsoOffset(-55), reference: "UTR HDFCN52611190044", decided_by: "Arjun Mehta", decided_at: fromNowDays(-56) }),
  ];
}

function fromNowDays(n: number): string {
  return new Date(Date.now() + n * 86_400_000).toISOString();
}

function todayIsoOffset(n: number): string {
  return fromNowDays(n).slice(0, 10);
}

/* ================================================================ reads */

function priced(o: StoredPo) {
  return priceOrder({
    currency: o.currency,
    incoterm: o.incoterm,
    lines: o.lines.map((l) => ({ quantity: l.quantity, unit_price: l.unit_price, discount_pct: l.discount_pct })),
    freight: o.freight_amount,
    insurance: o.insurance_amount,
    insurance_rate_pct: o.insurance_rate_pct,
    insurance_cover_pct: o.insurance_cover_pct,
    discount_pct: o.discount_pct,
    discount_amount: o.discount_amount,
  });
}

function read(o: StoredPo): PurchaseOrderRead {
  const p = priced(o);
  const complete = p.status === "complete" ? p.totals : null;
  const visible = mockCostsVisible();
  const amount = (v: string | null) => (visible ? v : null);
  return {
    id: o.id,
    ref: o.ref,
    trade_direction: o.trade_direction,
    trade_flow: o.trade_flow,
    currency: o.currency,
    minor_units: minorUnits(o.currency) ?? 2,
    incoterm: o.incoterm as PurchaseOrderRead["incoterm"],
    incoterm_place: o.incoterm_place,
    payment_terms: o.payment_terms,
    notes: o.notes,
    freight_amount: amount(o.freight_amount),
    insurance_amount: amount(complete && o.insurance_rate_pct ? complete.insurance : o.insurance_amount),
    insurance_rate_pct: amount(o.insurance_rate_pct),
    insurance_cover_pct: o.insurance_cover_pct,
    discount_pct: amount(o.discount_pct),
    discount_amount: amount(o.discount_amount),
    pricing_status: p.status === "complete" ? "complete" : "incomplete",
    pricing_missing: p.status === "incomplete" ? p.missing : [],
    subtotal_amount: amount(complete?.subtotal ?? null),
    discount_total: amount(complete?.discount ?? null),
    goods_amount: amount(complete?.goods ?? null),
    insurance_total: amount(complete?.insurance ?? null),
    total_amount: amount(complete?.total ?? null),
    cost_total: null,
    margin_amount: null,
    margin_pct: null,
    costs_visible: visible,
    version: o.version,
    created_at: o.created_at,
    updated_at: o.updated_at,
    archived_at: o.archived_at,
    status: o.status,
    status_reason: o.status_reason,
    supplier_id: o.supplier_id,
    supplier_name: partyById(o.supplier_id)?.name ?? null,
    sales_order_id: o.sales_order_id,
    order_date: o.order_date,
    cargo_ready_date: o.cargo_ready_date,
    acknowledged_on: o.acknowledged_on,
  };
}

function detail(o: StoredPo): PurchaseOrderDetail {
  const p = priced(o);
  const lineResults = p.status === "complete" ? p.totals.lines : p.status === "incomplete" ? p.lines : o.lines.map(() => null);
  const visible = mockCostsVisible();
  const lines: PurchaseOrderLineRead[] = o.lines.map((l, i) => ({
    id: l.id,
    line_no: i + 1,
    product_id: l.product_id,
    description: l.description,
    quantity: l.quantity,
    unit: l.unit,
    packing: l.packing,
    unit_price: visible ? l.unit_price : null,
    discount_pct: l.discount_pct,
    line_amount: visible ? (lineResults[i]?.gross ?? null) : null,
    line_discount: visible ? (lineResults[i]?.discount ?? null) : null,
    line_total: visible ? (lineResults[i]?.net ?? null) : null,
    sales_order_line_id: l.sales_order_line_id,
    // Goods receipts live in the stock mock; here nothing is received yet (balance = ordered - accepted).
    received_qty: "0",
    accepted_qty: "0",
    rejected_qty: "0",
    balance_qty: l.quantity,
  }));
  return { ...read(o), lines, document: poDocuments.get(o.id) ?? null, receipt_status: "not_received" };
}

function filtered(q: PurchaseOrderListParams): StoredPo[] {
  return orders
    .filter((o) => !o.archived_at)
    .filter((o) => !q.status?.length || q.status.includes(o.status))
    .filter((o) => !q.supplier_id || o.supplier_id === q.supplier_id)
    .filter((o) => !q.sales_order_id || o.sales_order_id === q.sales_order_id)
    .filter((o) => matchesQuery(q.q, o.ref, partyById(o.supplier_id)?.name, ...o.lines.map((l) => l.description)))
    .sort((a, b) => b.order_date.localeCompare(a.order_date) || b.ref.localeCompare(a.ref));
}

/* ================================================================ writes */

function requireOrder(id: string): StoredPo {
  const o = orders.find((x) => x.id === id);
  if (!o) throw notFound("Purchase order");
  return o;
}

function save(next: StoredPo): StoredPo {
  orders = orders.map((x) => (x.id === next.id ? next : x));
  return next;
}

function checkSupplier(id: string) {
  const p = partyById(id);
  if (!p) throw unprocessable("supplier_not_found", "Supplier not found.");
  if (!partyHasRole(p, "supplier")) throw unprocessable("not_a_supplier", `${p.name} isn't a supplier. Add the supplier role first.`);
}

function str(v: unknown): string | null {
  if (v === undefined || v === null || v === "") return null;
  const d = tryDec(v as string);
  return d ? toPlain(d) : String(v);
}

function buildLines(lines: readonly PurchaseOrderLineIn[], currency: string, keep: readonly StoredPoLine[] = []): StoredPoLine[] {
  const missing = lines.filter((l) => !mockProduct(l.product_id) || mockProduct(l.product_id)!.archived_at);
  if (missing.length) throw unprocessable("product_not_found", "Some products don't exist or are archived.");
  lines.forEach((l, i) => {
    if (l.currency && l.currency !== currency) throw unprocessable("currency_mismatch", `Every line must be in ${currency}; one is in ${l.currency}. Convert it first.`, { line: i + 1 });
    if (!l.description?.trim()) throw fieldError(["lines", i, "description"], "description_required", "description_required");
  });
  return lines.map((l, i) => ({
    id: keep[i]?.id ?? newId(PO.line),
    product_id: l.product_id,
    description: l.description.trim(),
    quantity: str(l.quantity) ?? "0",
    unit: l.unit,
    packing: l.packing ?? null,
    unit_price: l.unit_price === undefined || l.unit_price === null || l.unit_price === "" ? null : toFixed(tryDec(l.unit_price as string)!, 4),
    discount_pct: str(l.discount_pct) ?? "0",
    sales_order_line_id: keep[i]?.sales_order_line_id ?? null,
  }));
}

/** Store only when the arithmetic accepts the inputs (an incomplete draft is fine; a contradiction is 422). */
function ensurePriceable(o: StoredPo) {
  const p = priced(o);
  if (p.status === "error") throw unprocessable(p.issue.code, p.issue.code, { field: p.issue.field, ...(p.issue.params ?? {}) });
}

export const mockPurchasingApi: PurchasingApi = {
  async list(q = {}) {
    requirePermission("trade:read");
    return mockResponse(pageOf(filtered(q).map(read), q.cursor, q.limit));
  },

  async board(q: PurchaseOrderBoardParams) {
    requirePermission("trade:read");
    const rows = filtered(q);
    const groups = new Map<string, StoredPo[]>();
    if (q.group_by === "stage" && q.show_empty) for (const s of q.status?.length ? q.status : (Object.keys(STATUS_LABEL) as PurchaseOrderStatus[])) groups.set(s, []);
    for (const o of rows) {
      const key = q.group_by === "stage" ? o.status : o.supplier_id;
      groups.set(key, [...(groups.get(key) ?? []), o]);
    }
    const order = Object.keys(STATUS_LABEL);
    const out = [...groups].map(([key, items]) => {
      const reads = items.map(read);
      return {
        key,
        label: q.group_by === "stage" ? STATUS_LABEL[key as PurchaseOrderStatus] : (partyById(key)?.name ?? "No supplier"),
        count: items.length,
        totals: mockCostsVisible() ? totalsByCurrency(reads) : [],
        items: reads.slice(0, 20),
        next_cursor: items.length > 20 ? "20" : null,
      };
    });
    out.sort((a, b) => (q.group_by === "stage" ? order.indexOf(a.key) - order.indexOf(b.key) : a.label.localeCompare(b.label)));
    return mockResponse({ group_by: q.group_by, groups: out });
  },

  async get(id) {
    requirePermission("trade:read");
    return mockResponse(detail(requireOrder(id)));
  },

  async create(body) {
    requirePermission("trade:write");
    checkSupplier(body.supplier_id);
    if (!body.lines.length) throw unprocessable("no_lines", "Add at least one line.");
    if (minorUnits(body.currency) === null) throw unprocessable("unknown_currency", `${body.currency} isn't a currency we can price in.`);
    refSeq += 1;
    const now = nowIso();
    const o: StoredPo = {
      id: newId(PO.order),
      ref: `PO-26-${String(refSeq).padStart(4, "0")}`,
      status: "draft",
      status_reason: null,
      trade_direction: body.trade_direction ?? "export",
      trade_flow: body.trade_flow ?? "direct",
      supplier_id: body.supplier_id,
      sales_order_id: body.sales_order_id ?? null,
      currency: body.currency,
      incoterm: body.incoterm ?? null,
      incoterm_place: body.incoterm_place ?? null,
      payment_terms: body.payment_terms ?? null,
      notes: body.notes ?? null,
      order_date: body.order_date ?? todayIso(),
      cargo_ready_date: body.cargo_ready_date ?? null,
      acknowledged_on: null,
      freight_amount: str(body.freight_amount),
      insurance_amount: str(body.insurance_amount),
      insurance_rate_pct: str(body.insurance_rate_pct),
      insurance_cover_pct: str(body.insurance_cover_pct) ?? "110",
      discount_pct: str(body.discount_pct),
      discount_amount: str(body.discount_amount),
      lines: buildLines(body.lines, body.currency),
      version: 1,
      created_at: now,
      updated_at: now,
      archived_at: null,
    };
    ensurePriceable(o);
    orders = [o, ...orders];
    return mockResponse(detail(o));
  },

  async update(id, body, version) {
    requirePermission("trade:write");
    const o = requireOrder(id);
    if (o.archived_at) throw conflict("subject_archived", "This record is archived. Restore it to change it.");
    checkVersion(o.version, version);
    const issue = updateIssue(o, body);
    if (issue) {
      if (issue.code === "ack_status") throw conflict("ack_status", "The supplier's confirmation can be recorded only on an issued order.", { status: o.status });
      throw conflict("not_editable", `A ${STATUS_LABEL[o.status].toLowerCase()} purchase order can't change ${issue.params?.fields ?? "that"}.`, { status: o.status });
    }
    const next: StoredPo = { ...o };
    const b = body as Record<string, unknown>;
    for (const k of ["incoterm", "incoterm_place", "payment_terms", "notes", "order_date", "cargo_ready_date", "acknowledged_on", "currency"] as const) {
      if (b[k] !== undefined) (next as unknown as Record<string, unknown>)[k] = b[k];
    }
    for (const k of ["freight_amount", "insurance_amount", "insurance_rate_pct", "discount_pct", "discount_amount"] as const) {
      if (b[k] !== undefined) next[k] = str(b[k]);
    }
    if (b.insurance_cover_pct !== undefined) next.insurance_cover_pct = str(b.insurance_cover_pct) ?? "110";
    if (body.lines) next.lines = buildLines(body.lines, next.currency, o.lines);
    if (body.acknowledged_on && o.status === "issued") next.status = "acknowledged";
    next.version = o.version + 1;
    next.updated_at = nowIso();
    ensurePriceable(next);
    return mockResponse(detail(save(next)));
  },

  async transition(id, body, version) {
    requirePermission("trade:write");
    const o = requireOrder(id);
    if (o.archived_at) throw conflict("subject_archived", "This record is archived. Restore it to change it.");
    if (version !== null) checkVersion(o.version, version);
    const issue = transitionIssue(o.status, body.to, body.reason);
    if (issue?.code === "bad_transition") throw conflict("bad_transition", `A purchase order can't go from ${STATUS_LABEL[o.status]} to ${STATUS_LABEL[body.to]}.`, { from: o.status, to: body.to });
    if (issue?.code === "reason_required") throw conflict("reason_required", "Give a reason for this change.", { to: body.to });
    return mockResponse(detail(save({ ...o, status: body.to, status_reason: body.reason ?? o.status_reason, version: o.version + 1, updated_at: nowIso() })));
  },

  async archive(id, version) {
    requirePermission("trade:write");
    const o = requireOrder(id);
    if (o.archived_at) throw conflict("subject_archived", "This purchase order is archived already.");
    checkVersion(o.version, version);
    if (o.status !== "draft") throw conflict("not_a_draft", "Only a draft purchase order can be archived. Cancel it with a reason instead.");
    const deps = [...dependentProviders].flatMap((fn) => fn(id)).filter((d) => d.count > 0);
    if (deps.length) throw hasDependents("Other records still use this purchase order.", deps);
    save({ ...o, archived_at: nowIso(), version: o.version + 1, updated_at: nowIso() });
    await mockResponse(null);
  },

  async restore(id) {
    requirePermission("records:archived");
    const o = requireOrder(id);
    if (!o.archived_at) throw unprocessable("not_archived", "This record isn't archived.");
    return mockResponse(detail(save({ ...o, archived_at: null, version: o.version + 1, updated_at: nowIso() })));
  },

  // MOCK: GET /outgoing-payments?purchase_order_id= not in openapi.json
  async payments(poId) {
    requirePermission("trade:read");
    requireOrder(poId);
    if (!mockCostsVisible()) throw forbidden("Your role can't see supplier costs.", "costs_hidden");
    return mockResponse(payments.filter((p) => p.purchase_order_id === poId).sort((a, b) => b.created_at.localeCompare(a.created_at)));
  },

  // MOCK: POST /outgoing-payments not in openapi.json
  async createPayment(body) {
    if (!mockCan("finance:write") && !mockCan("trade:write")) throw forbidden("Your role doesn't allow this.");
    const o = requireOrder(body.purchase_order_id);
    if (o.archived_at) throw conflict("subject_archived", "This record is archived.");
    if (!OPEN.has(o.status) || o.status === "draft") throw conflict("not_payable", "Advances go against an issued, open purchase order.");
    const total = read(o).total_amount;
    const counted = advancesTotal(payments.filter((p) => p.purchase_order_id === o.id), o.currency);
    const issue = advanceIssue(body, { currency: o.currency, total_amount: total }, counted);
    if (issue) throw fieldError(issue.field ?? "amount", issue.code, issue.code);
    refSeq += 1;
    const now = nowIso();
    const recorded = !!body.paid_on && !!body.reference;
    if (recorded && body.paid_on! > todayIso()) throw fieldError("paid_on", "paid_on_future", "paid_on_future");
    const p: OutgoingPayment = {
      id: newId(PO.payment),
      ref: `OP-26-${String(refSeq).padStart(4, "0")}`,
      kind: body.kind ?? "advance",
      purchase_order_id: o.id,
      purchase_order_ref: o.ref,
      supplier_id: o.supplier_id,
      supplier_name: partyById(o.supplier_id)?.name ?? "",
      amount: toFixed(tryDec(body.amount)!, minorUnits(o.currency) ?? 2),
      currency: o.currency,
      paid_on: recorded ? body.paid_on! : null,
      reference: recorded ? body.reference! : null,
      // Nothing leaves without approval: a request to pay waits in Approvals.
      status: recorded ? "recorded" : "awaiting_approval",
      approval_id: recorded ? null : newId(0xa110),
      requested_by: "You",
      decided_by: null,
      decided_at: null,
      reason: null,
      notes: body.notes ?? null,
      version: 1,
      created_at: now,
      updated_at: now,
    };
    payments = [p, ...payments];
    return mockResponse(p);
  },

  // MOCK: decided through POST /approvals/{approval_id}/approve|reject (the approvals module)
  async decidePayment(id, decision, reason) {
    requirePermission("approvals:decide");
    const p = payments.find((x) => x.id === id);
    if (!p) throw notFound("Payment");
    if (p.status !== "awaiting_approval") throw conflict("not_pending", "This payment isn't waiting for a decision.");
    if (decision === "reject" && !reason?.trim()) throw conflict("reason_required", "Give a reason to reject.");
    const next: OutgoingPayment = { ...p, status: decision === "approve" ? "approved" : "rejected", decided_by: "You", decided_at: nowIso(), reason: reason ?? null, version: p.version + 1, updated_at: nowIso() };
    payments = payments.map((x) => (x.id === id ? next : x));
    return mockResponse(next);
  },

  // MOCK: PATCH /outgoing-payments/{id} not in openapi.json
  async markPaymentPaid(id, body, version) {
    if (!mockCan("finance:write")) throw forbidden("Only finance can mark a payment paid.");
    const p = payments.find((x) => x.id === id);
    if (!p) throw notFound("Payment");
    checkVersion(p.version, version);
    if (p.status !== "approved") throw conflict("not_approved", "Only an approved payment can be marked paid.");
    if (!body.reference?.trim()) throw fieldError("reference", "reference_required", "reference_required");
    if (!body.paid_on || body.paid_on > todayIso()) throw fieldError("paid_on", "paid_on_future", "paid_on_future");
    const next: OutgoingPayment = { ...p, status: "paid", paid_on: body.paid_on, reference: body.reference.trim(), version: p.version + 1, updated_at: nowIso() };
    payments = payments.map((x) => (x.id === id ? next : x));
    return mockResponse(next);
  },

  // MOCK: POST /outgoing-payments/{id}/cancel not in openapi.json
  async cancelPayment(id, reason, version) {
    if (!mockCan("finance:write") && !mockCan("trade:write")) throw forbidden("Your role doesn't allow this.");
    const p = payments.find((x) => x.id === id);
    if (!p) throw notFound("Payment");
    checkVersion(p.version, version);
    if (p.status === "paid" || p.status === "recorded") throw conflict("already_paid", "A paid payment can't be cancelled; record a refund instead.");
    if (!reason.trim()) throw conflict("reason_required", "Give a reason for this change.");
    const next: OutgoingPayment = { ...p, status: "cancelled", reason, version: p.version + 1, updated_at: nowIso() };
    payments = payments.map((x) => (x.id === id ? next : x));
    return mockResponse(next);
  },
};
