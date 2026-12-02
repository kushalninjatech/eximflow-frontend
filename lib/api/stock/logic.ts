/**
 * Pure stock logic: receipt line checks and receiving progress per PO line, lot availability and expiry, FEFO
 * allocation suggestions, stock summaries by product, and the certificate-of-analysis verdict (spec vs results).
 * The rules are the plan's (API_PLAN §6, P1); the backend will own them once its endpoints ship.
 */
import { add, cmp, dec, max, min, mul, sub, sum, toPlain, tryDec, type Dec, type DecInput } from "@/lib/api/products/decimal";
import type { Issue } from "@/lib/api/products/logic";
import type { ProductSpec } from "@/lib/api/products/types";
import type { CoaResult, GoodsReceipt, GoodsReceiptLineIn, Lot, QcStatus, StockRow } from "./types";

/** Over-receipt tolerance on the ordered quantity (a supplier may ship a little more; beyond this it's refused). */
export const OVER_RECEIPT_TOLERANCE_PCT = "5";
/** Lots expiring within this many days are flagged. */
export const EXPIRY_WARN_DAYS = 90;


/* ================================================================ receiving */

export interface ReceiptLineContext {
  ordered: string;
  /** Accepted so far on posted receipts for this PO line. */
  acceptedSoFar: string;
  tolerancePct?: string;
}

/** Checks one receipt line (GRN-01): received > 0, accepted + rejected = received, a reason for rejects, within tolerance, dates in order. */
export function checkReceiptLine(l: GoodsReceiptLineIn, ctx: ReceiptLineContext, i = 0): Issue[] {
  const issues: Issue[] = [];
  const f = (k: string) => `lines.${i}.${k}`;
  const rec = tryDec(l.received_qty);
  const acc = tryDec(l.accepted_qty);
  const rej = tryDec(l.rejected_qty || "0");
  if (!rec || cmp(rec, 0) <= 0) issues.push({ code: "received_positive", field: f("received_qty") });
  if (!acc || cmp(acc, 0) < 0) issues.push({ code: "number_invalid", field: f("accepted_qty") });
  if (!rej || cmp(rej, 0) < 0) issues.push({ code: "number_invalid", field: f("rejected_qty") });
  if (rec && acc && rej && cmp(add(acc, rej), rec) !== 0) issues.push({ code: "qty_mismatch", field: f("accepted_qty"), params: { received: toPlain(rec) } });
  if (rej && cmp(rej, 0) > 0 && !l.rejection_reason?.trim()) issues.push({ code: "rejection_reason_required", field: f("rejection_reason") });
  if (acc) {
    const limit = mul(ctx.ordered, add(1, mul(ctx.tolerancePct ?? OVER_RECEIPT_TOLERANCE_PCT, "0.01")));
    const after = add(ctx.acceptedSoFar, acc);
    if (cmp(after, limit) > 0) issues.push({ code: "over_receipt", field: f("accepted_qty"), params: { ordered: toPlain(ctx.ordered), left: toPlain(max(sub(limit, ctx.acceptedSoFar), 0)) } });
  }
  if (l.mfg_date && l.expiry_date && l.expiry_date < l.mfg_date) issues.push({ code: "expiry_before_mfg", field: f("expiry_date") });
  return issues;
}

export type ReceiptState = "none" | "partial" | "complete" | "over";

export interface LineProgress {
  purchase_order_line_id: string;
  ordered: string;
  received: string;
  accepted: string;
  rejected: string;
  /** Ordered − accepted, never negative. */
  outstanding: string;
  state: ReceiptState;
}

/** Receiving progress of each PO line over posted receipts (the PO record's Receipts tab). */
export function receiptProgress(poLines: readonly { id: string; quantity: string }[], receipts: readonly Pick<GoodsReceipt, "status" | "lines">[]): LineProgress[] {
  const posted = receipts.filter((r) => r.status === "posted").flatMap((r) => r.lines);
  return poLines.map((pl) => {
    const mine = posted.filter((l) => l.purchase_order_line_id === pl.id);
    const received = sum(mine.map((l) => l.received_qty));
    const accepted = sum(mine.map((l) => l.accepted_qty));
    const rejected = sum(mine.map((l) => l.rejected_qty));
    const c = cmp(accepted, pl.quantity);
    const state: ReceiptState = cmp(accepted, 0) === 0 ? "none" : c < 0 ? "partial" : c === 0 ? "complete" : "over";
    return { purchase_order_line_id: pl.id, ordered: pl.quantity, received: toPlain(received), accepted: toPlain(accepted), rejected: toPlain(rejected), outstanding: toPlain(max(sub(pl.quantity, accepted), 0)), state };
  });
}

/** The receipt form's defaults: what's still outstanding per line, all accepted. */
export function receiptDraft(progress: readonly LineProgress[]): GoodsReceiptLineIn[] {
  return progress
    .filter((p) => cmp(p.outstanding, 0) > 0)
    .map((p) => ({ purchase_order_line_id: p.purchase_order_line_id, received_qty: p.outstanding, accepted_qty: p.outstanding, rejected_qty: "0", rejection_reason: null, lot_no: null, batch_no: null, mfg_date: null, expiry_date: null }));
}

/** A lot number when the person leaves it empty: GRN ref + line number ("GRN-26-0012/1"). */
export function defaultLotNo(receiptRef: string, lineNo: number): string {
  return `${receiptRef}/${lineNo}`;
}

/* ================================================================ lots */

export function freeOf(lot: Pick<Lot, "quantity_on_hand" | "quantity_reserved">): Dec {
  return max(sub(lot.quantity_on_hand, lot.quantity_reserved), 0);
}

export type ExpiryState = "none" | "ok" | "expiring" | "expired";

export function expiryState(expiry: string | null | undefined, today: string, warnDays = EXPIRY_WARN_DAYS): ExpiryState {
  if (!expiry) return "none";
  if (expiry < today) return "expired";
  const days = Math.round((Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  return days <= warnDays ? "expiring" : "ok";
}

/** Only released lots can be reserved: passed QC, not expired, enough free. */
export function allocationIssue(lot: Pick<Lot, "qc_status" | "expiry_date" | "quantity_on_hand" | "quantity_reserved">, quantity: DecInput, today: string): Issue | null {
  const q = tryDec(quantity);
  if (!q || cmp(q, 0) <= 0) return { code: "quantity_positive", field: "quantity" };
  if (lot.qc_status !== "passed") return { code: "lot_not_released", params: { qc: lot.qc_status } };
  if (expiryState(lot.expiry_date, today) === "expired") return { code: "lot_expired" };
  const free = freeOf(lot);
  if (cmp(q, free) > 0) return { code: "insufficient_stock", field: "quantity", params: { free: toPlain(free) } };
  return null;
}

/** QC changes allowed while a lot is reserved: failing or holding it would strand the reservations. */
export function qcChangeIssue(lot: Pick<Lot, "qc_status" | "quantity_reserved">, to: QcStatus): Issue | null {
  if ((to === "failed" || to === "on_hold") && cmp(lot.quantity_reserved, 0) > 0) return { code: "lot_allocated", params: { reserved: toPlain(lot.quantity_reserved) } };
  return null;
}

export interface FefoPick {
  lot_id: string;
  lot_no: string;
  quantity: string;
}

/**
 * First-expiry-first-out suggestion for STK-03: released, unexpired lots of the product in expiry order (no
 * expiry last, then oldest receipt), taking what's free until `quantity` is covered. `shortfall` > 0 when stock
 * isn't enough.
 */
export function suggestFefo(lots: readonly Lot[], productId: string, quantity: DecInput, today: string, warehouseId?: string | null): { picks: FefoPick[]; shortfall: string } {
  const eligible = lots
    .filter((l) => l.product_id === productId && (!warehouseId || l.warehouse_id === warehouseId) && l.qc_status === "passed" && expiryState(l.expiry_date, today) !== "expired" && cmp(freeOf(l), 0) > 0)
    .sort((a, b) => (a.expiry_date ?? "9999-12-31").localeCompare(b.expiry_date ?? "9999-12-31") || a.created_at.localeCompare(b.created_at));
  let left = dec(quantity);
  const picks: FefoPick[] = [];
  for (const l of eligible) {
    if (cmp(left, 0) <= 0) break;
    const take = min(freeOf(l), left);
    picks.push({ lot_id: l.id, lot_no: l.lot_no, quantity: toPlain(take) });
    left = sub(left, take);
  }
  return { picks, shortfall: toPlain(max(left, 0)) };
}

/** STK-01: one row per product over its lots. */
export function stockByProduct(lots: readonly Lot[], today: string, includeEmpty = false): StockRow[] {
  const byProduct = new Map<string, Lot[]>();
  for (const l of lots) byProduct.set(l.product_id, [...(byProduct.get(l.product_id) ?? []), l]);
  const rows: StockRow[] = [];
  for (const [productId, ls] of byProduct) {
    const live = ls.filter((l) => cmp(l.quantity_on_hand, 0) > 0);
    if (!live.length && !includeEmpty) continue;
    const onHand = sum(live.map((l) => l.quantity_on_hand));
    const reserved = sum(live.map((l) => l.quantity_reserved));
    const expiries = live.map((l) => l.expiry_date).filter((e): e is string => !!e).sort();
    rows.push({
      product_id: productId,
      sku: ls[0].sku,
      product_name: ls[0].product_name,
      unit: ls[0].unit,
      on_hand: toPlain(onHand),
      reserved: toPlain(reserved),
      free: toPlain(sum(live.map((l) => freeOf(l)))),
      lots: live.length,
      earliest_expiry: expiries[0] ?? null,
      expired: toPlain(sum(live.filter((l) => expiryState(l.expiry_date, today) === "expired").map((l) => l.quantity_on_hand))),
      not_released: toPlain(sum(live.filter((l) => l.qc_status !== "passed").map((l) => l.quantity_on_hand))),
      warehouses: [...new Set(live.map((l) => l.warehouse_name))].sort(),
    });
  }
  return rows.sort((a, b) => a.product_name.localeCompare(b.product_name));
}

/* ================================================================ certificate of analysis (QC-02) */

export type CoaVerdict = "pass" | "fail" | "missing" | "check";

export interface CoaRow {
  spec_id: string;
  parameter: string;
  method: string | null;
  unit: string | null;
  /** "0.785 – 0.7865", "≥ 99.9", "≤ 0.1", or the text requirement. */
  limit: { min: string | null; max: string | null; text: string | null };
  result: string | null;
  verdict: CoaVerdict;
}

/**
 * Spec vs results per parameter: numeric results inside [min, max] pass; outside fail; no result is missing;
 * a text requirement with a text result needs a person to check it. The certificate can be generated only when
 * nothing fails or is missing.
 */
export function coaRows(specs: readonly ProductSpec[], results: readonly CoaResult[]): { rows: CoaRow[]; verdict: "pass" | "fail" | "incomplete"; canGenerate: boolean } {
  const rows = [...specs]
    .sort((a, b) => a.position - b.position)
    .map<CoaRow>((s) => {
      const r = results.find((x) => x.spec_id === s.id);
      const limit = { min: s.min_value, max: s.max_value, text: s.text_limit };
      if (!r || (r.value === null && !r.text_value?.trim())) return { spec_id: s.id, parameter: s.parameter, method: s.method, unit: s.unit, limit, result: null, verdict: "missing" };
      if (r.value !== null) {
        const v = tryDec(r.value);
        if (!v) return { spec_id: s.id, parameter: s.parameter, method: s.method, unit: s.unit, limit, result: r.value, verdict: "fail" };
        const low = s.min_value ? cmp(v, s.min_value) >= 0 : true;
        const high = s.max_value ? cmp(v, s.max_value) <= 0 : true;
        const numeric = !!s.min_value || !!s.max_value;
        return { spec_id: s.id, parameter: s.parameter, method: s.method, unit: s.unit, limit, result: toPlain(v), verdict: !numeric ? "check" : low && high ? "pass" : "fail" };
      }
      return { spec_id: s.id, parameter: s.parameter, method: s.method, unit: s.unit, limit, result: r.text_value, verdict: s.min_value || s.max_value ? "fail" : "check" };
    });
  const anyFail = rows.some((r) => r.verdict === "fail");
  const anyMissing = rows.some((r) => r.verdict === "missing");
  return { rows, verdict: anyFail ? "fail" : anyMissing ? "incomplete" : "pass", canGenerate: rows.length > 0 && !anyFail && !anyMissing };
}

/** The lot's QC status an inspection result sets (QC-01). */
export function qcFromInspection(result: "passed" | "failed" | "conditional"): QcStatus {
  return result === "passed" ? "passed" : result === "failed" ? "failed" : "on_hold";
}

