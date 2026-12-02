/**
 * Pure rules for bills lodged with a bank, ported from the backend (ADR 0100: `bank_submission_states.py`,
 * `bank_submission_service.py`) plus what BNK-01…BNK-05 need on screen: register buckets and totals, maturity
 * suggestions, discrepancy moves, the new-bill checks, the covering letter's content and facility figures.
 * No I/O; `today` (YYYY-MM-DD) is passed in. Amounts are exact decimal strings.
 */
import type { Money, Tone } from "@/lib/api/core/types";
import { add, gt, isZero, lte, max, money, percentOf, sub, sum, toPlain, tryDec } from "@/lib/api/lc/decimal";
import { addDays, dayTone, daysUntil, drawingRefusal } from "@/lib/api/lc/logic";
import type {
  BankDiscrepancy,
  BankFacility,
  BankRoute,
  BankSubmission,
  BankSubmissionCreateInput,
  BankSubmissionStatus,
  DiscrepancyResolution,
  DiscrepancyUpdate,
  DrawdownStatus,
  FacilityDrawdown,
  SubmissionDocument,
  SubmissionTarget,
  SubmissionWarning,
} from "./types";
import { BANK_STATUSES, OPEN_DISCREPANCY_STATUSES, TERMINAL_SUBMISSION_STATUSES } from "./types";

/* ------------------------------------------------------------------ */
/* the status machine (bank_submission_states.py)                      */
/* ------------------------------------------------------------------ */

/**
 * draft → submitted → forwarded → accepted → settled; submitted | forwarded → settled (sight bills);
 * submitted | forwarded | accepted → refused (a reason); draft | submitted → cancelled (a reason).
 * `accepted` is reached only through the acceptance endpoint (date, maturity, reference).
 */
export const MOVES: Readonly<Record<BankSubmissionStatus, readonly BankSubmissionStatus[]>> = {
  draft: ["submitted", "cancelled"],
  submitted: ["forwarded", "settled", "refused", "cancelled"],
  forwarded: ["settled", "refused"],
  accepted: ["settled", "refused"],
  settled: [],
  refused: [],
  cancelled: [],
};

export const NEEDS_REASON: readonly BankSubmissionStatus[] = ["refused", "cancelled"];
export const NEEDS_DATE: readonly BankSubmissionStatus[] = ["submitted", "settled"];
const ACCEPTABLE_FROM: readonly BankSubmissionStatus[] = ["submitted", "forwarded"];

export type MoveCode = "illegal_transition" | "use_acceptance" | "reason_required" | "date_required";

export function moveRefusal(current: BankSubmissionStatus, to: BankSubmissionStatus, o: { reason?: string | null; hasDate: boolean }): MoveCode | null {
  if (to === "accepted") return "use_acceptance";
  if (!MOVES[current].includes(to)) return "illegal_transition";
  if (NEEDS_REASON.includes(to) && !(o.reason ?? "").trim()) return "reason_required";
  if (NEEDS_DATE.includes(to) && !o.hasDate) return "date_required";
  return null;
}

/** Bills that are accepted before they are paid: D/A, or a tenor after sight. */
export const isUsance = (route: BankRoute, tenorDays: number) => route === "da" || tenorDays > 0;

export const canAccept = (current: BankSubmissionStatus, route: BankRoute, tenorDays: number) => ACCEPTABLE_FROM.includes(current) && isUsance(route, tenorDays);

/** Moves the page can offer (acceptance included when it applies), in the backend's order. */
export function allowedMoves(current: BankSubmissionStatus, route: BankRoute, tenorDays: number): BankSubmissionStatus[] {
  const out = new Set<BankSubmissionStatus>(MOVES[current]);
  if (canAccept(current, route, tenorDays)) out.add("accepted");
  return BANK_STATUSES.filter((s) => out.has(s));
}

export const isTerminal = (status: BankSubmissionStatus) => TERMINAL_SUBMISSION_STATUSES.includes(status);

/** What each move's dialog asks for. */
export function moveForm(to: SubmissionTarget | "accepted"): { date: boolean; reference: boolean; amount: boolean; reason: boolean; maturity: boolean } {
  return {
    date: to === "submitted" || to === "settled" || to === "forwarded" || to === "accepted",
    reference: to === "submitted" || to === "accepted",
    amount: to === "settled",
    reason: to === "refused" || to === "cancelled",
    maturity: to === "accepted",
  };
}

/* ------------------------------------------------------------------ */
/* editing (ADR 0100 §2)                                               */
/* ------------------------------------------------------------------ */

/** What may still change once a bill has left the draft. */
export const AFTER_DRAFT_FIELDS = ["bank_reference", "counterparty_bank", "notes", "documents"] as const;

/** Fields a PATCH may touch in this status (null = everything: drafts take every term). */
export function editableFields(status: BankSubmissionStatus): readonly string[] | null {
  if (isTerminal(status)) return ["notes"];
  if (status !== "draft") return AFTER_DRAFT_FIELDS;
  return null;
}

/** Fields in `sent` the status doesn't allow (409 submission_locked). */
export function lockedFields(status: BankSubmissionStatus, sent: readonly string[]): string[] {
  const allowed = editableFields(status);
  return allowed === null ? [] : sent.filter((f) => !allowed.includes(f)).sort();
}

/* ------------------------------------------------------------------ */
/* acceptance and maturity (BNK-04)                                    */
/* ------------------------------------------------------------------ */

export type TenorBasis = "sight" | "bl_date" | "invoice_date" | "acceptance" | "unknown";

/** What a tenor counts from, read from its wording ("60 DAYS FROM BILL OF LADING DATE" → bl_date). */
export function tenorBasis(tenorText: string | null | undefined, tenorDays: number): TenorBasis {
  const t = (tenorText ?? "").toUpperCase();
  if (tenorDays === 0 && (!t || /\bSIGHT\b/.test(t))) return "sight";
  if (/B\/L|\bBL\b|BILL OF LADING|SHIPMENT|ON BOARD/.test(t)) return "bl_date";
  if (/INVOICE/.test(t)) return "invoice_date";
  if (/SIGHT|ACCEPTANCE/.test(t)) return "acceptance";
  return "unknown";
}

/** The maturity BNK-04 pre-fills: the tenor from its basis date (acceptance when the basis isn't known). */
export function suggestedMaturity(o: { tenorDays: number; tenorText?: string | null; acceptanceDate: string; blDate?: string | null; invoiceDate?: string | null }): string {
  const basis = tenorBasis(o.tenorText, o.tenorDays);
  const from = basis === "bl_date" && o.blDate ? o.blDate : basis === "invoice_date" && o.invoiceDate ? o.invoiceDate : o.acceptanceDate;
  return addDays(from, o.tenorDays);
}

export type AcceptanceCode = "acceptance_not_applicable" | "acceptance_before_submission" | "future_date" | "maturity_before_acceptance" | "open_discrepancies";

/** Why BNK-04 can't be saved, or null. */
export function acceptanceRefusal(sub: Pick<BankSubmission, "status" | "route" | "tenor_days" | "submitted_on">, o: { date: string; maturity: string; today: string; openDiscrepancies: number }): AcceptanceCode | null {
  if (!canAccept(sub.status, sub.route, sub.tenor_days)) return "acceptance_not_applicable";
  if (sub.submitted_on && o.date < sub.submitted_on) return "acceptance_before_submission";
  if (o.date > addDays(o.today, 1)) return "future_date";
  if (o.maturity < o.date) return "maturity_before_acceptance";
  if (o.openDiscrepancies > 0) return "open_discrepancies";
  return null;
}

/** Accepted and past maturity without settlement. */
export const isOverdue = (sub: Pick<BankSubmission, "status" | "maturity_date">, today: string) => sub.status === "accepted" && !!sub.maturity_date && sub.maturity_date < today;

export const daysToMaturity = (sub: Pick<BankSubmission, "status" | "maturity_date">, today: string) => (sub.status === "accepted" ? daysUntil(sub.maturity_date, today) : null);

/* ------------------------------------------------------------------ */
/* discrepancies (BNK-03)                                              */
/* ------------------------------------------------------------------ */

export const isOpenDiscrepancy = (status: DiscrepancyResolution) => OPEN_DISCREPANCY_STATUSES.includes(status);

/** open → waiver sought → corrected / waived / refused (open may resolve directly). Resolved ones don't change. */
export function discrepancyMoves(status: DiscrepancyResolution): DiscrepancyResolution[] {
  if (status === "open") return ["waiver_sought", "corrected", "waived", "refused"];
  if (status === "waiver_sought") return ["corrected", "waived", "refused"];
  return [];
}

export type DiscrepancyCode = "discrepancy_not_presented" | "discrepancy_before_submission" | "discrepancy_resolved" | "fee_currency" | "resolved_before_raised" | "resolved_on_open";

/** Recording a discrepancy: only once the documents are with the bank, not dated before the submission. */
export function newDiscrepancyRefusal(sub: Pick<BankSubmission, "status" | "submitted_on">, raisedOn: string): DiscrepancyCode | null {
  if (sub.status === "draft" || sub.status === "cancelled" || sub.status === "settled") return "discrepancy_not_presented";
  if (sub.submitted_on && raisedOn < sub.submitted_on) return "discrepancy_before_submission";
  return null;
}

/** Updating one: open ones only, a fee needs its currency, a resolution date not before it was raised. */
export function discrepancyUpdateRefusal(row: Pick<BankDiscrepancy, "status" | "raised_on" | "fee_amount" | "fee_currency">, patch: DiscrepancyUpdate, today: string): DiscrepancyCode | null {
  if (!isOpenDiscrepancy(row.status)) return "discrepancy_resolved";
  const fee = "fee_amount" in patch ? patch.fee_amount : row.fee_amount;
  const cur = "fee_currency" in patch ? patch.fee_currency : row.fee_currency;
  if ((fee === null || fee === undefined) !== (cur === null || cur === undefined)) return "fee_currency";
  const status = patch.status ?? row.status;
  if (!isOpenDiscrepancy(status)) {
    if ((patch.resolved_on ?? today) < row.raised_on) return "resolved_before_raised";
  } else if (patch.resolved_on) return "resolved_on_open";
  return null;
}

export const openDiscrepancyCount = (rows: readonly Pick<BankDiscrepancy, "status">[]) => rows.filter((d) => isOpenDiscrepancy(d.status)).length;

/** Discrepancy fees charged so far, per currency (exact). */
export function discrepancyFees(rows: readonly Pick<BankDiscrepancy, "fee_amount" | "fee_currency">[]): Money[] {
  const by = new Map<string, string>();
  for (const r of rows) if (r.fee_amount && r.fee_currency) by.set(r.fee_currency, toPlain(add(by.get(r.fee_currency) ?? "0", r.fee_amount)));
  return [...by.entries()].map(([currency, amount]) => ({ currency, amount: money(amount, currency) }));
}

/* ------------------------------------------------------------------ */
/* UCP warnings on a presentation under an LC                          */
/* ------------------------------------------------------------------ */

/** The warnings the API adds to a bill under an LC once it is submitted (art. 6(e) and 14(c)). */
export function presentationWarnings(o: { submittedOn: string | null; lc: { expiry_date: string; presentation_days: number } | null; firstSailed: string | null }): SubmissionWarning[] {
  if (!o.lc || !o.submittedOn) return [];
  const out: SubmissionWarning[] = [];
  if (o.submittedOn > o.lc.expiry_date) out.push({ code: "presented_after_expiry", message: `Presented after the LC expired on ${o.lc.expiry_date} (UCP 600 art. 6(e)).` });
  if (o.firstSailed) {
    const deadline = addDays(o.firstSailed, o.lc.presentation_days);
    if (o.submittedOn > deadline) out.push({ code: "late_presentation", message: `Presented later than ${o.lc.presentation_days} days after shipment (${deadline}, UCP 600 art. 14(c)).` });
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* new bill (BNK-02)                                                   */
/* ------------------------------------------------------------------ */

export type NewBillIssue =
  | { field: "lc_id"; code: "lc_required" | "lc_not_for_route" }
  | { field: "amount"; code: "amount_positive" | "lc_amount_exceeded"; available?: string }
  | { field: "currency"; code: "lc_currency"; currency: string }
  | { field: "lc_id"; code: "lc_closed" }
  | { field: "shipment_ids"; code: "shipments_required" }
  | { field: "documents"; code: "document_twice" }
  | { field: "tenor_days"; code: "tenor_range" }
  | { field: "drawee_id"; code: "drawee_required" };

/**
 * What BNK-02 checks before creating: an LC for the LC route (and only then), a positive amount, at least one
 * shipment, each document once, a sane tenor, a drawee for collections, and under an LC its currency and balance.
 */
export function newBillIssues(input: Partial<BankSubmissionCreateInput>, lc?: { status: Parameters<typeof drawingRefusal>[0]["status"]; currency: string; balance: string } | null): NewBillIssue[] {
  const out: NewBillIssue[] = [];
  if (input.route === "lc" && !input.lc_id) out.push({ field: "lc_id", code: "lc_required" });
  if (input.route && input.route !== "lc" && input.lc_id) out.push({ field: "lc_id", code: "lc_not_for_route" });
  const amount = tryDec(input.amount ?? null);
  if (amount === null || !gt(amount, 0)) out.push({ field: "amount", code: "amount_positive" });
  if (!input.shipment_ids?.length) out.push({ field: "shipment_ids", code: "shipments_required" });
  const ids = (input.documents ?? []).map((d) => d.document_id);
  if (new Set(ids).size !== ids.length) out.push({ field: "documents", code: "document_twice" });
  const tenor = input.tenor_days ?? 0;
  if (!Number.isInteger(tenor) || tenor < 0 || tenor > 720) out.push({ field: "tenor_days", code: "tenor_range" });
  if ((input.route === "dp" || input.route === "da") && !input.drawee_id) out.push({ field: "drawee_id", code: "drawee_required" });
  if (lc && amount !== null && input.currency) {
    const refusal = drawingRefusal(lc, lc.balance, { amount: toPlain(amount), currency: input.currency });
    if (refusal === "lc_closed") out.push({ field: "lc_id", code: "lc_closed" });
    if (refusal === "lc_currency") out.push({ field: "currency", code: "lc_currency", currency: lc.currency });
    if (refusal === "lc_amount_exceeded") out.push({ field: "amount", code: "lc_amount_exceeded", available: lc.balance });
  }
  return out;
}

/** BNK-02 prefill: the shipments' invoice value when they share a currency (else null). */
export function prefillAmount(shipments: readonly { currency: string; value: string }[]): Money | null {
  if (!shipments.length) return null;
  const currency = shipments[0].currency;
  if (shipments.some((s) => s.currency !== currency)) return null;
  return { currency, amount: money(sum(shipments.map((s) => s.value)), currency) };
}

/** The route a payment method suggests (sales order / shipment terms → BNK-02 default). */
export function routeForPaymentMethod(method: string | null | undefined): BankRoute | null {
  const m = (method ?? "").toLowerCase();
  if (m.startsWith("lc")) return "lc";
  if (m === "dp" || m === "cad" || m.includes("documents_against_payment")) return "dp";
  if (m === "da" || m.includes("documents_against_acceptance")) return "da";
  if (m.includes("open_account") || m.includes("advance")) return "direct";
  return null;
}

/* ------------------------------------------------------------------ */
/* covering letter (BNK-02 generates it)                               */
/* ------------------------------------------------------------------ */

export interface CoveringLetter {
  heading: "presentation" | "collection" | "direct";
  /** Our reference (the bill's ref) and the bank's, once known. */
  ref: string;
  bankReference: string | null;
  bank: string | null;
  drawee: string | null;
  amount: Money;
  tenor: string;
  lcNumber: string | null;
  shipments: string[];
  enclosures: { name: string; documentTypeCode: string; originals: number | null; copies: number | null }[];
  /** Standard instructions by route (the screen lets the person edit them before generating). */
  instructions: InstructionKey[];
}

export type InstructionKey = "negotiate_under_lc" | "send_by_courier" | "deliver_against_payment" | "deliver_against_acceptance" | "advise_acceptance_and_maturity" | "charges_for_drawee" | "protest_waived" | "credit_account";

/** The content of the covering letter the documents module renders (template `lc_cover`). */
export function coveringLetter(sub: Pick<BankSubmission, "ref" | "route" | "bank_reference" | "bank_name" | "drawee_name" | "currency" | "amount" | "tenor_text" | "tenor_days" | "lc_number" | "shipments" | "documents" | "credit_account_id">): CoveringLetter {
  const instructions: InstructionKey[] = [];
  if (sub.route === "lc") instructions.push("negotiate_under_lc", "send_by_courier");
  if (sub.route === "dp") instructions.push("deliver_against_payment", "send_by_courier", "charges_for_drawee", "protest_waived");
  if (sub.route === "da") instructions.push("deliver_against_acceptance", "advise_acceptance_and_maturity", "send_by_courier", "charges_for_drawee", "protest_waived");
  if (sub.credit_account_id) instructions.push("credit_account");
  return {
    heading: sub.route === "lc" ? "presentation" : sub.route === "direct" ? "direct" : "collection",
    ref: sub.ref,
    bankReference: sub.bank_reference,
    bank: sub.bank_name ?? null,
    drawee: sub.drawee_name ?? null,
    amount: { amount: sub.amount, currency: sub.currency },
    tenor: sub.tenor_text || (sub.tenor_days ? `${sub.tenor_days} days` : "At sight"),
    lcNumber: sub.lc_number ?? null,
    shipments: (sub.shipments ?? []).map((s) => s.ref),
    enclosures: (sub.documents ?? []).map((d: SubmissionDocument) => ({ name: d.file_name, documentTypeCode: d.document_type_code, originals: d.originals, copies: d.copies })),
    instructions,
  };
}

/* ------------------------------------------------------------------ */
/* register (BNK-01)                                                   */
/* ------------------------------------------------------------------ */

export type Bucket = "draft" | "with_bank" | "accepted" | "overdue" | "settled" | "closed";
export const BUCKETS: readonly Bucket[] = ["draft", "with_bank", "accepted", "overdue", "settled", "closed"];

export function bucketOf(sub: Pick<BankSubmission, "status" | "maturity_date">, today: string): Bucket {
  if (sub.status === "draft") return "draft";
  if (sub.status === "submitted" || sub.status === "forwarded") return "with_bank";
  if (sub.status === "accepted") return isOverdue(sub, today) ? "overdue" : "accepted";
  if (sub.status === "settled") return "settled";
  return "closed";
}

export interface SubmissionRow {
  id: string;
  ref: string;
  route: BankRoute;
  status: BankSubmissionStatus;
  bucket: Bucket;
  bank: string | null;
  drawee: string | null;
  lcNumber: string | null;
  shipments: string[];
  amount: Money;
  settled: Money | null;
  submittedOn: string | null;
  bankReference: string | null;
  maturity: { on: string; days: number; tone: Tone } | null;
  openDiscrepancies: number;
  warnings: string[];
  attention: ("overdue" | "discrepancies" | "warnings" | "maturity_soon")[];
}

export function submissionRow(sub: BankSubmission, today: string): SubmissionRow {
  const days = daysToMaturity(sub, today);
  const attention: SubmissionRow["attention"] = [];
  if (isOverdue(sub, today)) attention.push("overdue");
  if ((sub.open_discrepancies ?? 0) > 0) attention.push("discrepancies");
  if (sub.warnings?.length) attention.push("warnings");
  if (days !== null && days >= 0 && days <= 7) attention.push("maturity_soon");
  return {
    id: sub.id,
    ref: sub.ref,
    route: sub.route,
    status: sub.status,
    bucket: bucketOf(sub, today),
    bank: sub.bank_name ?? null,
    drawee: sub.drawee_name ?? null,
    lcNumber: sub.lc_number ?? null,
    shipments: (sub.shipments ?? []).map((s) => s.ref),
    amount: { amount: sub.amount, currency: sub.currency },
    settled: sub.settled_amount ? { amount: sub.settled_amount, currency: sub.currency } : null,
    submittedOn: sub.submitted_on,
    bankReference: sub.bank_reference,
    maturity: sub.maturity_date && days !== null ? { on: sub.maturity_date, days, tone: days < 0 ? "block" : dayTone(days) } : null,
    openDiscrepancies: sub.open_discrepancies ?? 0,
    warnings: (sub.warnings ?? []).map((w) => w.code),
    attention,
  };
}

/** Outstanding (with the bank or accepted, not settled) per currency, and per bucket counts. */
export function registerSummary(rows: readonly SubmissionRow[]): { counts: Record<Bucket, number>; outstanding: Money[]; overdue: Money[] } {
  const counts = Object.fromEntries(BUCKETS.map((b) => [b, 0])) as Record<Bucket, number>;
  const outstanding = new Map<string, string>();
  const overdue = new Map<string, string>();
  for (const r of rows) {
    counts[r.bucket] += 1;
    if (r.bucket === "with_bank" || r.bucket === "accepted" || r.bucket === "overdue") outstanding.set(r.amount.currency, toPlain(add(outstanding.get(r.amount.currency) ?? "0", r.amount.amount)));
    if (r.bucket === "overdue") overdue.set(r.amount.currency, toPlain(add(overdue.get(r.amount.currency) ?? "0", r.amount.amount)));
  }
  const list = (m: Map<string, string>) => [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([currency, amount]) => ({ currency, amount: money(amount, currency) }));
  return { counts, outstanding: list(outstanding), overdue: list(overdue) };
}

/** Short-paid amount on settlement (bank charges, discrepancy fees): amount − settled, when positive. */
export function shortfall(bill: Pick<BankSubmission, "amount" | "settled_amount" | "currency">): Money | null {
  if (!bill.settled_amount) return null;
  const d = sub(bill.amount, bill.settled_amount);
  return gt(d, 0) ? { amount: money(d, bill.currency), currency: bill.currency } : null;
}

/* ------------------------------------------------------------------ */
/* bank facilities (BNK-05)                                            */
/* ------------------------------------------------------------------ */

export function drawdownStatus(d: Pick<FacilityDrawdown, "repaid_on" | "due_on">, today: string): DrawdownStatus {
  if (d.repaid_on) return "repaid";
  if (d.due_on && d.due_on < today) return "overdue";
  return "outstanding";
}

/** Drawn (outstanding drawdowns), available (never below zero) and utilisation of a facility. */
export function facilityFigures(f: Pick<BankFacility, "limit_amount" | "currency">, drawdowns: readonly Pick<FacilityDrawdown, "amount" | "repaid_on">[]): { drawn: string; available: string; utilisedPct: string } {
  const drawn = sum(drawdowns.filter((d) => !d.repaid_on).map((d) => d.amount));
  return {
    drawn: money(drawn, f.currency),
    available: money(max(sub(f.limit_amount, drawn), 0), f.currency),
    utilisedPct: isZero(f.limit_amount) ? "0.00" : percentOf(drawn, f.limit_amount, 2),
  };
}

export type DrawdownCode = "facility_archived" | "amount_positive" | "limit_exceeded" | "due_before_drawn" | "already_repaid" | "repaid_before_drawn";

export function drawdownRefusal(f: Pick<BankFacility, "archived_at" | "limit_amount" | "currency">, outstanding: readonly Pick<FacilityDrawdown, "amount" | "repaid_on">[], d: { amount: string; drawn_on: string; due_on?: string | null }): DrawdownCode | null {
  if (f.archived_at) return "facility_archived";
  const amount = tryDec(d.amount);
  if (amount === null || !gt(amount, 0)) return "amount_positive";
  const { available } = facilityFigures(f, outstanding);
  if (!lte(amount, available)) return "limit_exceeded";
  if (d.due_on && d.due_on < d.drawn_on) return "due_before_drawn";
  return null;
}

/** Days to the due date and its tone (overdue → block). */
export function drawdownDue(d: Pick<FacilityDrawdown, "due_on" | "repaid_on">, today: string): { days: number; tone: Tone } | null {
  if (d.repaid_on || !d.due_on) return null;
  const days = daysUntil(d.due_on, today)!;
  return { days, tone: days < 0 ? "block" : dayTone(days) };
}
