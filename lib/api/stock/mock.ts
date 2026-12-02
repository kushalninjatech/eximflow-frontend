/**
 * Mock adapter for goods receipts, lots, allocations and inspections. Every endpoint here is MOCK (not in
 * openapi.json). Rules (API_PLAN §6 + the plan's screens): receipts only against issued, open purchase orders,
 * accepted + rejected = received, over-receipt beyond tolerance refused, accepted quantities become lots
 * pending QC; reversing needs a reason and untouched lots; only released (QC passed, unexpired) free stock can be
 * reserved; failing/holding a reserved lot is refused; inspections set lots' QC status.
 */
import { mockResponse } from "@/lib/api/core/mock";
import { add, cmp, sub, sum, toPlain, tryDec } from "@/lib/api/products/decimal";
import { checkVersion, conflict, fieldError, hasDependents, matchesQuery, newId, notFound, nowIso, pageOf, requirePermission, todayIso, unprocessable } from "@/lib/api/products/mock-kit";
import { mockProduct } from "@/lib/api/products/mock";
import { partyById } from "@/lib/api/products/parties";
import { mockPurchaseOrder, registerPurchaseOrderDependents } from "@/lib/api/purchasing/mock";
import { SALES_ORDERS, SHIPMENTS } from "@/lib/api/purchasing/fixtures";
import { allocationIssue, checkReceiptLine, defaultLotNo, expiryState, freeOf, qcChangeIssue, qcFromInspection, stockByProduct } from "./logic";
import { inspectionFixtures, lotFixtures, receiptFixtures, ST, warehouseFixtures } from "./fixtures";
import type { StockApi } from "./api";
import type { GoodsReceipt, Inspection, Lot, LotDetail, LotMovement } from "./types";

const RECEIVABLE = new Set(["issued", "acknowledged", "in_production", "ready", "dispatched"]);

let warehouses = warehouseFixtures();
let receipts: GoodsReceipt[] = receiptFixtures();
let lots: LotDetail[] = lotFixtures();
let inspections: Inspection[] = inspectionFixtures();
let grnSeq = 100;
let insSeq = 100;

export function resetStockMock(): void {
  warehouses = warehouseFixtures();
  receipts = receiptFixtures();
  lots = lotFixtures();
  inspections = inspectionFixtures();
  grnSeq = 100;
  insSeq = 100;
}

registerPurchaseOrderDependents((poId) => {
  const refs = receipts.filter((r) => r.purchase_order_id === poId && r.status === "posted").map((r) => r.ref);
  return refs.length ? [{ subject_type: "goods_receipt", label: "Goods receipts", count: refs.length, refs }] : [];
});

function withFree<T extends Lot>(l: T): T {
  return { ...l, quantity_free: toPlain(freeOf(l)) };
}

function summary(l: LotDetail): Lot {
  const { movements: _m, allocations: _a, ...rest } = l;
  void _m;
  void _a;
  return withFree(rest);
}

function requireLot(id: string): LotDetail {
  const l = lots.find((x) => x.id === id);
  if (!l) throw notFound("Lot");
  return l;
}

function saveLot(next: LotDetail): LotDetail {
  lots = lots.map((x) => (x.id === next.id ? next : x));
  return withFree(next);
}

function movement(kind: LotMovement["kind"], quantity: string, ref: string | null, note: string | null = null): LotMovement {
  return { id: newId(ST.movement), at: nowIso(), kind, quantity, ref, note };
}

function warehouseName(id: string): string {
  const w = warehouses.find((x) => x.id === id);
  if (!w) throw unprocessable("warehouse_unknown", "Choose a warehouse in this workspace.");
  return w.name;
}

export const mockStockApi: StockApi = {
  // MOCK: GET /warehouses not in openapi.json
  async warehouses() {
    requirePermission("trade:read");
    return mockResponse(warehouses);
  },

  // MOCK: GET /goods-receipts not in openapi.json
  async receipts(q = {}) {
    requirePermission("trade:read");
    const rows = receipts
      .filter((r) => !q.purchase_order_id || r.purchase_order_id === q.purchase_order_id)
      .filter((r) => !q.warehouse_id || r.warehouse_id === q.warehouse_id)
      .filter((r) => !q.status || r.status === q.status)
      .sort((a, b) => b.received_on.localeCompare(a.received_on) || b.ref.localeCompare(a.ref));
    return mockResponse(pageOf(rows, q.cursor, q.limit));
  },

  // MOCK: GET /goods-receipts/{id} not in openapi.json
  async receipt(id) {
    requirePermission("trade:read");
    const r = receipts.find((x) => x.id === id);
    if (!r) throw notFound("Goods receipt");
    return mockResponse(r);
  },

  // MOCK: POST /goods-receipts not in openapi.json
  async createReceipt(body) {
    requirePermission("trade:write");
    const po = mockPurchaseOrder(body.purchase_order_id);
    if (!po) throw notFound("Purchase order");
    if (po.archived_at || !RECEIVABLE.has(po.status)) throw conflict("po_not_receivable", "Goods can be received only against an issued, open purchase order.", { status: po.status });
    const whName = warehouseName(body.warehouse_id);
    if (!body.received_on || body.received_on > todayIso()) throw fieldError("received_on", "received_on_future", "received_on_future");
    if (!body.lines.length) throw unprocessable("no_lines", "Add at least one line.");
    const posted = receipts.filter((r) => r.purchase_order_id === po.id && r.status === "posted").flatMap((r) => r.lines);
    const seen = new Set<string>();
    body.lines.forEach((l, i) => {
      const pl = po.lines.find((x) => x.id === l.purchase_order_line_id);
      if (!pl) throw fieldError(["lines", i, "purchase_order_line_id"], "po_line_unknown", "po_line_unknown");
      if (seen.has(pl.id)) throw fieldError(["lines", i, "purchase_order_line_id"], "po_line_duplicate", "po_line_duplicate");
      seen.add(pl.id);
      const acceptedSoFar = toPlain(sum(posted.filter((x) => x.purchase_order_line_id === pl.id).map((x) => x.accepted_qty)));
      const issues = checkReceiptLine(l, { ordered: pl.quantity, acceptedSoFar }, i);
      if (issues.length) {
        const first = issues[0];
        if (first.code === "over_receipt") throw unprocessable("over_receipt", `Line ${i + 1}: more than ordered (${first.params?.ordered}); at most ${first.params?.left} more can be accepted.`, { line: i + 1, ...first.params });
        throw fieldError(first.field!.split("."), first.code, first.code);
      }
    });
    grnSeq += 1;
    const ref = `GRN-26-${String(grnSeq).padStart(4, "0")}`;
    const now = nowIso();
    const receiptId = newId(ST.receipt);
    const supplier = partyById(po.supplier_id);
    const newLots: LotDetail[] = [];
    const lines = body.lines.map((l, i) => {
      const pl = po.lines.find((x) => x.id === l.purchase_order_line_id)!;
      const product = mockProduct(pl.product_id)!;
      const accepted = toPlain(tryDec(l.accepted_qty)!);
      let lotIdValue: string | null = null;
      const lotNo = l.lot_no?.trim() || defaultLotNo(ref, i + 1);
      if (cmp(accepted, 0) > 0) {
        lotIdValue = newId(ST.lot);
        newLots.push({
          id: lotIdValue,
          lot_no: lotNo,
          batch_no: l.batch_no ?? null,
          product_id: product.id,
          sku: product.sku,
          product_name: product.name,
          warehouse_id: body.warehouse_id,
          warehouse_name: whName,
          unit: pl.unit,
          quantity_received: accepted,
          quantity_on_hand: accepted,
          quantity_reserved: "0",
          quantity_free: accepted,
          mfg_date: l.mfg_date ?? null,
          expiry_date: l.expiry_date ?? null,
          qc_status: "pending",
          coa_document_id: null,
          goods_receipt_id: receiptId,
          goods_receipt_ref: ref,
          supplier_name: supplier?.name ?? null,
          results: [],
          version: 1,
          created_at: now,
          updated_at: now,
          movements: [movement("receipt", accepted, ref)],
          allocations: [],
        });
      }
      return {
        id: newId(ST.receiptLine),
        purchase_order_line_id: pl.id,
        product_id: product.id,
        sku: product.sku,
        product_name: product.name,
        unit: pl.unit,
        received_qty: toPlain(tryDec(l.received_qty)!),
        accepted_qty: accepted,
        rejected_qty: toPlain(tryDec(l.rejected_qty || "0")!),
        rejection_reason: l.rejection_reason ?? null,
        lot_id: lotIdValue,
        lot_no: lotIdValue ? lotNo : null,
        batch_no: l.batch_no ?? null,
        mfg_date: l.mfg_date ?? null,
        expiry_date: l.expiry_date ?? null,
      };
    });
    const r: GoodsReceipt = {
      id: receiptId,
      ref,
      purchase_order_id: po.id,
      purchase_order_ref: po.ref,
      supplier_id: po.supplier_id,
      supplier_name: supplier?.name ?? "",
      warehouse_id: body.warehouse_id,
      warehouse_name: whName,
      received_on: body.received_on,
      status: "posted",
      reversal_reason: null,
      notes: body.notes ?? null,
      lines,
      version: 1,
      created_at: now,
      updated_at: now,
    };
    receipts = [r, ...receipts];
    lots = [...newLots, ...lots];
    return mockResponse(r);
  },

  // MOCK: PATCH /goods-receipts/{id} not in openapi.json
  async updateReceipt(id, body, version) {
    requirePermission("trade:write");
    const r = receipts.find((x) => x.id === id);
    if (!r) throw notFound("Goods receipt");
    checkVersion(r.version, version);
    if (r.status === "reversed") throw conflict("receipt_reversed", "This receipt was reversed.");
    if (body.received_on && body.received_on > todayIso()) throw fieldError("received_on", "received_on_future", "received_on_future");
    const next = { ...r, notes: body.notes !== undefined ? body.notes : r.notes, received_on: body.received_on ?? r.received_on, version: r.version + 1, updated_at: nowIso() };
    receipts = receipts.map((x) => (x.id === id ? next : x));
    return mockResponse(next);
  },

  // MOCK: POST /goods-receipts/{id}/reverse not in openapi.json
  async reverseReceipt(id, reason, version) {
    requirePermission("trade:write");
    const r = receipts.find((x) => x.id === id);
    if (!r) throw notFound("Goods receipt");
    checkVersion(r.version, version);
    if (r.status === "reversed") throw conflict("receipt_reversed", "This receipt was reversed already.");
    if (!reason.trim()) throw conflict("reason_required", "Give a reason for this change.");
    const mine = lots.filter((l) => l.goods_receipt_id === id);
    const used = mine.filter((l) => cmp(l.quantity_reserved, 0) > 0 || cmp(l.quantity_on_hand, l.quantity_received) !== 0);
    if (used.length) {
      throw hasDependents("Stock from this receipt is already reserved or used.", [{ subject_type: "lot", label: "Lots in use", count: used.length, refs: used.map((l) => l.lot_no) }]);
    }
    lots = lots.map((l) => (l.goods_receipt_id === id ? { ...l, quantity_on_hand: "0", movements: [...l.movements, movement("reversal", `-${l.quantity_on_hand}`, r.ref, reason)], version: l.version + 1, updated_at: nowIso() } : l));
    const next: GoodsReceipt = { ...r, status: "reversed", reversal_reason: reason, version: r.version + 1, updated_at: nowIso() };
    receipts = receipts.map((x) => (x.id === id ? next : x));
    return mockResponse(next);
  },

  // MOCK: GET /stock not in openapi.json
  async stock(q = {}) {
    requirePermission("trade:read");
    const rows = stockByProduct(
      lots.filter((l) => !q.warehouse_id || l.warehouse_id === q.warehouse_id),
      todayIso(),
      q.include_empty,
    ).filter((r) => matchesQuery(q.q, r.sku, r.product_name));
    return mockResponse(rows);
  },

  // MOCK: GET /lots not in openapi.json
  async lots(q = {}) {
    requirePermission("trade:read");
    const today = todayIso();
    const rows = lots
      .filter((l) => q.include_empty || cmp(l.quantity_on_hand, 0) > 0)
      .filter((l) => !q.product_id || l.product_id === q.product_id)
      .filter((l) => !q.warehouse_id || l.warehouse_id === q.warehouse_id)
      .filter((l) => !q.qc_status || l.qc_status === q.qc_status)
      .filter((l) => q.expiring_within_days === undefined || q.expiring_within_days === null || (!!l.expiry_date && ["expired", "expiring"].includes(expiryState(l.expiry_date, today, q.expiring_within_days))))
      .filter((l) => matchesQuery(q.q, l.lot_no, l.batch_no, l.sku, l.product_name))
      .sort((a, b) => (a.expiry_date ?? "9999").localeCompare(b.expiry_date ?? "9999") || a.lot_no.localeCompare(b.lot_no))
      .map(summary);
    return mockResponse(pageOf(rows, q.cursor, q.limit));
  },

  // MOCK: GET /lots/{id} not in openapi.json
  async lot(id) {
    requirePermission("trade:read");
    return mockResponse(withFree(requireLot(id)));
  },

  // MOCK: POST /lots not in openapi.json
  async createLot(body) {
    requirePermission("trade:write");
    const product = mockProduct(body.product_id);
    if (!product || product.archived_at) throw unprocessable("product_not_found", "Product not found.");
    const whName = warehouseName(body.warehouse_id);
    const q = tryDec(body.quantity);
    if (!q || cmp(q, 0) <= 0) throw fieldError("quantity", "quantity_positive", "quantity_positive");
    if (!body.lot_no?.trim()) throw fieldError("lot_no", "lot_no_required", "lot_no_required");
    if (lots.some((l) => l.product_id === body.product_id && l.lot_no === body.lot_no.trim())) throw conflict("lot_no_taken", `Lot ${body.lot_no} already exists for this product.`);
    if (body.mfg_date && body.expiry_date && body.expiry_date < body.mfg_date) throw fieldError("expiry_date", "expiry_before_mfg", "expiry_before_mfg");
    const now = nowIso();
    const qty = toPlain(q);
    const l: LotDetail = {
      id: newId(ST.lot),
      lot_no: body.lot_no.trim(),
      batch_no: body.batch_no ?? null,
      product_id: product.id,
      sku: product.sku,
      product_name: product.name,
      warehouse_id: body.warehouse_id,
      warehouse_name: whName,
      unit: body.unit || product.unit,
      quantity_received: qty,
      quantity_on_hand: qty,
      quantity_reserved: "0",
      quantity_free: qty,
      mfg_date: body.mfg_date ?? null,
      expiry_date: body.expiry_date ?? null,
      qc_status: body.qc_status ?? "pending",
      coa_document_id: null,
      goods_receipt_id: null,
      goods_receipt_ref: null,
      supplier_name: null,
      results: [],
      version: 1,
      created_at: now,
      updated_at: now,
      movements: [movement("adjustment", qty, "Opening stock")],
      allocations: [],
    };
    lots = [l, ...lots];
    return mockResponse(withFree(l));
  },

  // MOCK: PATCH /lots/{id} not in openapi.json
  async updateLot(id, body, version) {
    requirePermission("trade:write");
    const l = requireLot(id);
    checkVersion(l.version, version);
    if (body.qc_status && body.qc_status !== l.qc_status) {
      const issue = qcChangeIssue(l, body.qc_status);
      if (issue) throw conflict(issue.code, `This lot has ${issue.params?.reserved} ${l.unit} reserved. Release the reservations first.`);
    }
    const mfg = body.mfg_date !== undefined ? body.mfg_date : l.mfg_date;
    const exp = body.expiry_date !== undefined ? body.expiry_date : l.expiry_date;
    if (mfg && exp && exp < mfg) throw fieldError("expiry_date", "expiry_before_mfg", "expiry_before_mfg");
    const moves = body.qc_status && body.qc_status !== l.qc_status ? [...l.movements, movement("qc", "0", null, `QC: ${l.qc_status} → ${body.qc_status}`)] : l.movements;
    const next: LotDetail = {
      ...l,
      batch_no: body.batch_no !== undefined ? body.batch_no : l.batch_no,
      mfg_date: mfg,
      expiry_date: exp,
      qc_status: body.qc_status ?? l.qc_status,
      coa_document_id: body.coa_document_id !== undefined ? body.coa_document_id : l.coa_document_id,
      results: body.results ?? l.results,
      movements: moves,
      version: l.version + 1,
      updated_at: nowIso(),
    };
    return mockResponse(saveLot(next));
  },

  // MOCK: POST /lots/{id}/allocations not in openapi.json
  async allocate(lotId, body) {
    requirePermission("trade:write");
    const l = requireLot(lotId);
    const issue = allocationIssue(l, body.quantity, todayIso());
    if (issue) {
      if (issue.field) throw fieldError(issue.field, issue.code, issue.code);
      throw conflict(issue.code, issue.code === "lot_expired" ? "This lot is past its expiry date." : `This lot isn't released for use (QC ${issue.params?.qc}).`);
    }
    const subjects = body.subject_type === "sales_order" ? SALES_ORDERS : SHIPMENTS;
    const subject = subjects.find((s) => s.id === body.subject_id);
    if (!subject) throw unprocessable("subject_unknown", "Choose an open sales order or shipment.");
    const qty = toPlain(tryDec(body.quantity)!);
    const next: LotDetail = {
      ...l,
      quantity_reserved: toPlain(add(l.quantity_reserved, qty)),
      allocations: [...l.allocations, { id: newId(ST.allocation), lot_id: l.id, subject_type: body.subject_type, subject_id: subject.id, subject_ref: subject.ref, quantity: qty, unit: l.unit, created_at: nowIso() }],
      movements: [...l.movements, movement("allocation", qty, subject.ref)],
      version: l.version + 1,
      updated_at: nowIso(),
    };
    return mockResponse(saveLot(next));
  },

  // MOCK: DELETE /lots/{id}/allocations/{alloc_id} not in openapi.json
  async deallocate(lotId, allocationId) {
    requirePermission("trade:write");
    const l = requireLot(lotId);
    const a = l.allocations.find((x) => x.id === allocationId);
    if (!a) throw notFound("Allocation");
    const next: LotDetail = {
      ...l,
      quantity_reserved: toPlain(sub(l.quantity_reserved, a.quantity)),
      allocations: l.allocations.filter((x) => x.id !== allocationId),
      movements: [...l.movements, movement("release", `-${a.quantity}`, a.subject_ref)],
      version: l.version + 1,
      updated_at: nowIso(),
    };
    return mockResponse(saveLot(next));
  },

  // MOCK: GET /inspections not in openapi.json
  async inspections(q = {}) {
    requirePermission("trade:read");
    return mockResponse(inspections.filter((i) => !q.lot_id || i.lot_ids.includes(q.lot_id)).sort((a, b) => b.inspected_on.localeCompare(a.inspected_on)));
  },

  // MOCK: POST /inspections not in openapi.json
  async createInspection(body) {
    requirePermission("trade:write");
    if (!body.agency?.trim()) throw fieldError("agency", "agency_required", "agency_required");
    if (!body.inspected_on || body.inspected_on > todayIso()) throw fieldError("inspected_on", "date_future", "date_future");
    if (!body.lot_ids.length) throw fieldError("lot_ids", "lots_required", "lots_required");
    const chosen = body.lot_ids.map((id) => requireLot(id));
    const qc = qcFromInspection(body.result);
    for (const l of chosen) {
      const issue = qcChangeIssue(l, qc);
      if (issue) throw conflict(issue.code, `Lot ${l.lot_no} has ${issue.params?.reserved} ${l.unit} reserved. Release the reservations first.`, { lot_id: l.id });
    }
    insSeq += 1;
    const ins: Inspection = {
      id: newId(ST.inspection),
      ref: `INS-26-${String(insSeq).padStart(4, "0")}`,
      agency: body.agency.trim(),
      inspected_on: body.inspected_on,
      lot_ids: chosen.map((l) => l.id),
      lot_nos: chosen.map((l) => l.lot_no),
      result: body.result,
      report_document_id: body.report_document_id ?? null,
      notes: body.notes ?? null,
      version: 1,
      created_at: nowIso(),
    };
    inspections = [ins, ...inspections];
    for (const l of chosen) saveLot({ ...l, qc_status: qc, movements: [...l.movements, movement("qc", "0", ins.ref, `${body.agency}: ${body.result}`)], version: l.version + 1, updated_at: nowIso() });
    return mockResponse(ins);
  },
};
