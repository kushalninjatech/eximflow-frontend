/**
 * Invoice rules (backend ADR 0102, `app/services/payments/balance.py`, `invoice_lifecycle_service.py`,
 * `reminders.py`): the balance with credit and debit notes, the status it implies, which actions an invoice allows,
 * client-side checks that match the server's, the reminder ladder and the deterministic reminder draft.
 *
 *   adjusted    = total + debited − credited     what the buyer owes in all
 *   outstanding = adjusted − settled             what is still to come in
 */
import * as D from "@/lib/api/payments/decimal";
import { addDays, compareDates, daysBetween, isIsoDate } from "@/lib/api/payments/dates";
import { PATTERN_LABELS, REMINDER_TEMPLATES, REMINDER_TONE_LABELS, fillCopy } from "@/lib/api/payments/copy";
import { fmtMoney, problem, type RuleProblem } from "@/lib/api/payments/logic";
import type { Invoice, InvoiceDetail, InvoiceNote, InvoiceNoteCreate, InvoiceNoteUpdate, InvoiceStatus, InvoiceUpdate, PaymentPattern, ReminderTone } from "./api";

// ---------------------------------------------------------------- balance

export interface Balance {
  total: string;
  debited: string;
  credited: string;
  settled: string;
}

export function adjustedOf(b: Balance): string {
  return D.sub(D.add(b.total, b.debited), b.credited);
}

export function outstandingOf(b: Balance): string {
  return D.sub(adjustedOf(b), b.settled);
}

/** The invariant the database enforces. */
export function balanceValid(b: Balance): boolean {
  return D.isPositive(b.total) && !D.isNegative(b.debited) && !D.isNegative(b.credited) && !D.isNegative(b.settled) && !D.isNegative(outstandingOf(b));
}

/** Status of an issued invoice with this balance. */
export function issuedStatus(b: Balance): Extract<InvoiceStatus, "open" | "partially_paid" | "paid" | "credited"> {
  if (D.isZero(outstandingOf(b))) return D.isPositive(b.settled) ? "paid" : "credited";
  return D.isPositive(b.settled) ? "partially_paid" : "open";
}

/** The balance of an invoice read (null when amounts are hidden for this role). */
export function balanceOf(inv: Pick<Invoice, "total_amount" | "debited_amount" | "credited_amount" | "settled_amount">): Balance | null {
  if (inv.total_amount === null) return null;
  return { total: inv.total_amount, debited: inv.debited_amount ?? "0", credited: inv.credited_amount ?? "0", settled: inv.settled_amount ?? "0" };
}

export const OPEN_STATUSES: ReadonlySet<InvoiceStatus> = new Set(["open", "partially_paid"]);
export const SETTLED_STATUSES: ReadonlySet<InvoiceStatus> = new Set(["paid", "credited"]);
export const ISSUED_STATUSES: ReadonlySet<InvoiceStatus> = new Set(["open", "partially_paid", "paid", "credited"]);

export function isOpen(inv: Pick<Invoice, "status">): boolean {
  return OPEN_STATUSES.has(inv.status);
}

export type StatusTone = "neutral" | "warn" | "block" | "ok" | "muted";

/** Status pill tone: overdue open invoices are block, drafts neutral, settled ok, cancelled muted. */
export function invoiceTone(inv: Pick<Invoice, "status" | "days_overdue">): StatusTone {
  if (inv.status === "cancelled") return "muted";
  if (SETTLED_STATUSES.has(inv.status)) return "ok";
  if (inv.status === "draft") return "neutral";
  if (inv.days_overdue > 30) return "block";
  if (inv.days_overdue > 0) return "warn";
  return "neutral";
}

// ---------------------------------------------------------------- actions (INV-02 header)

export type InvoiceAction = "edit" | "finalize" | "record_payment" | "credit_note" | "debit_note" | "draft_reminder" | "cancel" | "print";

export interface ActionState {
  allowed: boolean;
  /** Why not (the server's copy key), when not allowed. */
  reason?: RuleProblem;
}

/** Which actions the invoice allows now, and why not. Permissions are checked separately (`finance:write`). */
export function invoiceActions(inv: InvoiceDetail | Invoice, hasLiveDependents?: { allocations: number; notes: number; remittances: number }): Record<InvoiceAction, ActionState> {
  const ok: ActionState = { allowed: true };
  const no = (p: RuleProblem): ActionState => ({ allowed: false, reason: p });
  const cancelled = inv.status === "cancelled";
  const draft = inv.status === "draft";
  const open = isOpen(inv);
  const settledAny = inv.settled_amount !== null && D.isPositive(inv.settled_amount ?? "0");
  const cancelReason = (): ActionState => {
    if (cancelled) return no(problem("invoice_cancelled", undefined, undefined, 409));
    if (settledAny || (hasLiveDependents?.allocations ?? 0) > 0) return no(problem("invoice_has_allocations", undefined, undefined, 409));
    if ((hasLiveDependents?.notes ?? 0) > 0) return no(problem("invoice_has_notes", undefined, undefined, 409));
    if ((hasLiveDependents?.remittances ?? 0) > 0) return no(problem("invoice_has_remittances", undefined, undefined, 409));
    return ok;
  };
  return {
    edit: draft ? ok : no(problem(cancelled ? "invoice_cancelled" : "invoice_locked", undefined, undefined, 409)),
    finalize: draft ? ok : no(problem(cancelled ? "invoice_cancelled" : "invoice_not_draft", undefined, undefined, 409)),
    record_payment: open ? ok : no(problem(draft ? "invoice_is_draft" : cancelled ? "invoice_cancelled" : "invoice_settled", undefined, undefined, 409)),
    credit_note: draft ? no(problem("invoice_is_draft", undefined, undefined, 409)) : cancelled ? no(problem("invoice_cancelled", undefined, undefined, 409)) : ok,
    debit_note: draft ? no(problem("invoice_is_draft", undefined, undefined, 409)) : cancelled ? no(problem("invoice_cancelled", undefined, undefined, 409)) : ok,
    draft_reminder: open ? ok : no(problem(draft ? "invoice_is_draft" : cancelled ? "invoice_cancelled" : "invoice_settled", undefined, undefined, 409)),
    cancel: cancelReason(),
    print: draft || cancelled ? { allowed: true } : ok,
  };
}

/** The one primary action for the record header. */
export function primaryAction(inv: Invoice): InvoiceAction | null {
  if (inv.status === "draft") return "finalize";
  if (isOpen(inv)) return "record_payment";
  return null;
}

// ---------------------------------------------------------------- client checks matching the server

/** Draft edit (PATCH): due ≥ issue, amount positive and within the currency's precision. */
export function draftProblem(inv: Pick<Invoice, "status" | "currency" | "issue_date" | "due_date" | "payment_terms_days">, patch: InvoiceUpdate): RuleProblem | null {
  if (inv.status === "cancelled") return problem("invoice_cancelled", undefined, undefined, 409);
  if (inv.status !== "draft") return problem("invoice_locked", undefined, undefined, 409);
  if (patch.amount !== undefined && patch.amount !== null) {
    const a = String(patch.amount);
    if (!D.isPositiveAmount(a)) return problem("amount_not_positive", undefined, "amount");
    if (!D.fitsMinorUnit(a, inv.currency)) return problem("amount_precision", { currency: inv.currency }, "amount");
  }
  const { issue, due } = datesAfter(inv, patch);
  if (compareDates(due, issue) < 0) return problem("due_before_issue", undefined, "due_date");
  return null;
}

/** Issue and due date after a draft edit (due follows terms days unless a due date is given). */
export function datesAfter(inv: Pick<Invoice, "issue_date" | "due_date" | "payment_terms_days">, patch: InvoiceUpdate): { issue: string; due: string; terms: number | null } {
  const issue = patch.issue_date ?? inv.issue_date;
  if (patch.due_date) return { issue, due: patch.due_date, terms: null };
  if (patch.payment_terms_days !== undefined && patch.payment_terms_days !== null) return { issue, due: addDays(issue, patch.payment_terms_days), terms: patch.payment_terms_days };
  if (patch.issue_date && inv.payment_terms_days !== null) return { issue, due: addDays(issue, inv.payment_terms_days), terms: inv.payment_terms_days };
  return { issue, due: inv.due_date, terms: inv.payment_terms_days };
}

/** Cancel: a reason, and nothing still pointing at the invoice. */
export function cancelProblem(inv: Pick<Invoice, "status" | "settled_amount">, reason: string, dependents: { allocations: number; notes: number; remittances: number }): RuleProblem | null {
  if (inv.status === "cancelled") return problem("invoice_cancelled", undefined, undefined, 409);
  if (!reason.trim()) return problem("cancel_reason_required", undefined, "reason");
  if ((inv.settled_amount && D.isPositive(inv.settled_amount)) || dependents.allocations > 0) return problem("invoice_has_allocations", undefined, undefined, 409);
  if (dependents.notes > 0) return problem("invoice_has_notes", undefined, undefined, 409);
  if (dependents.remittances > 0) return problem("invoice_has_remittances", undefined, undefined, 409);
  return null;
}

function checkBalance(before: Balance, after: Balance, currency: string): RuleProblem | null {
  if (balanceValid(after)) return null;
  if (D.gt(after.credited, before.credited)) return problem("credit_exceeds_outstanding", { outstanding: fmtMoney(outstandingOf(before), currency) }, "amount", 409);
  return problem("note_reduces_below_settled", { settled: fmtMoney(before.settled, currency) }, "amount", 409);
}

/** A new credit or debit note (INV-03), checked like the server. Returns the balance after it when valid. */
export function noteProblem(inv: Pick<Invoice, "status" | "currency"> & { balance: Balance }, body: InvoiceNoteCreate): RuleProblem | null {
  if (inv.status === "draft") return problem("invoice_is_draft", undefined, undefined, 409);
  if (inv.status === "cancelled") return problem("invoice_cancelled", undefined, undefined, 409);
  const amount = String(body.amount);
  if (!D.isPositiveAmount(amount)) return problem("amount_not_positive", undefined, "amount");
  if (!D.fitsMinorUnit(amount, inv.currency)) return problem("amount_precision", { currency: inv.currency }, "amount");
  if (body.tax_amount !== undefined && body.tax_amount !== null) {
    const tax = String(body.tax_amount);
    if (!D.isDecimal(tax) || D.isNegative(tax) || !D.fitsMinorUnit(tax, inv.currency)) return problem("amount_precision", { currency: inv.currency }, "tax_amount");
    if (D.gt(tax, amount)) return problem("note_tax_exceeds_amount", undefined, "tax_amount");
  }
  if (!body.reason?.trim()) return problem("request_reason_required", undefined, "reason");
  return checkBalance(inv.balance, balanceWithNote(inv.balance, body.kind, amount), inv.currency);
}

/** Balance after a note changes by a signed `delta`. */
export function balanceWithNote(b: Balance, kind: "credit" | "debit", delta: string): Balance {
  return kind === "credit" ? { ...b, credited: D.add(b.credited, delta) } : { ...b, debited: D.add(b.debited, delta) };
}

/** Change or cancel an issued note: the invoice moves by exactly the difference. */
export function noteUpdateProblem(
  inv: Pick<Invoice, "currency"> & { balance: Balance },
  note: Pick<InvoiceNote, "kind" | "amount" | "tax_amount" | "status">,
  body: InvoiceNoteUpdate,
): RuleProblem | null {
  if (note.status === "cancelled") return problem("note_cancelled", undefined, undefined, 409);
  const cancelling = body.status === "cancelled";
  const amount = body.amount !== undefined && body.amount !== null ? String(body.amount) : note.amount;
  const tax = body.tax_amount !== undefined ? (body.tax_amount === null ? null : String(body.tax_amount)) : note.tax_amount;
  if (!cancelling) {
    if (!D.isPositiveAmount(amount)) return problem("amount_not_positive", undefined, "amount");
    if (!D.fitsMinorUnit(amount, inv.currency)) return problem("amount_precision", { currency: inv.currency }, "amount");
    if (tax !== null && D.gt(tax, amount)) return problem("note_tax_exceeds_amount", undefined, "tax_amount");
  }
  const delta = noteDelta(note, body);
  return checkBalance(inv.balance, balanceWithNote(inv.balance, note.kind, delta), inv.currency);
}

/** How much a note update moves the invoice: −amount when cancelling, new − old otherwise. */
export function noteDelta(note: Pick<InvoiceNote, "amount">, body: InvoiceNoteUpdate): string {
  if (body.status === "cancelled") return D.neg(note.amount);
  if (body.amount === undefined || body.amount === null) return "0";
  return D.sub(String(body.amount), note.amount);
}

/** INV-03 preview: adjusted total and outstanding after the note. */
export function notePreview(b: Balance, kind: "credit" | "debit", amount: string, currency: string): { adjusted: string; outstanding: string } | null {
  if (!D.isDecimal(amount)) return null;
  const after = balanceWithNote(b, kind, amount);
  return { adjusted: D.roundMoney(adjustedOf(after), currency), outstanding: D.roundMoney(outstandingOf(after), currency) };
}

// ---------------------------------------------------------------- reminders (ADR 0044)

export const TONE_ORDER: readonly ReminderTone[] = ["courtesy", "friendly", "firm", "final"];
export const COURTESY_DAYS = 3;
export const MIN_GAP_DAYS = 7;

export function toneForDays(daysOverdue: number): ReminderTone | null {
  if (daysOverdue < -COURTESY_DAYS) return null;
  if (daysOverdue <= 0) return "courtesy";
  if (daysOverdue <= 14) return "friendly";
  if (daysOverdue <= 44) return "firm";
  return "final";
}

export interface PriorReminder {
  tone: ReminderTone;
  drafted_on: string;
}

/**
 * The tone of the next reminder, or null when none is due yet. Escalates with days overdue and with earlier
 * reminders (at least one step firmer), never sooner than `minGapDays` after the last overdue reminder; the
 * courtesy note goes out once.
 */
export function planReminder(daysOverdue: number, prior: readonly PriorReminder[], today: string, minGapDays = MIN_GAP_DAYS): ReminderTone | null {
  const byDays = toneForDays(daysOverdue);
  if (byDays === null) return null;
  if (!prior.length) return byDays;
  if (byDays === "courtesy") return null;
  const overdue = prior.filter((p) => p.tone !== "courtesy");
  if (overdue.length) {
    const last = overdue.reduce((a, b) => (a.drafted_on >= b.drafted_on ? a : b));
    if (daysBetween(last.drafted_on, today) < minGapDays) return null;
  }
  const firmest = Math.max(...prior.map((p) => TONE_ORDER.indexOf(p.tone)));
  const escalated = Math.min(firmest + 1, TONE_ORDER.length - 1);
  return TONE_ORDER[Math.max(TONE_ORDER.indexOf(byDays), escalated)];
}

export function toneLabel(tone: ReminderTone): string {
  return REMINDER_TONE_LABELS[tone];
}

/** Why "Draft reminder" is disabled, or null when one can be drafted now. */
export function reminderProblem(inv: Pick<Invoice, "status" | "due_date">, prior: readonly PriorReminder[], today: string, minGapDays = MIN_GAP_DAYS): RuleProblem | null {
  if (!isOpen(inv)) return problem(inv.status === "draft" ? "invoice_is_draft" : inv.status === "cancelled" ? "invoice_cancelled" : "invoice_settled", undefined, undefined, 409);
  return planReminder(daysBetween(inv.due_date, today), prior, today, minGapDays) ? null : problem("reminder_not_due", undefined, undefined, 409);
}

export interface ReminderFacts {
  company: string;
  customer: string;
  contact?: string | null;
  invoiceRef: string;
  currency: string;
  outstanding: string;
  dueDate: string;
  daysOverdue: number;
}

/** The deterministic draft for a tone. Never carries bank details. */
export function composeReminder(tone: ReminderTone, f: ReminderFacts): { subject: string; body: string } {
  const values = {
    company: f.company,
    customer: f.customer,
    greeting: f.contact || f.customer,
    invoice: f.invoiceRef,
    amount: fmtMoney(f.outstanding, f.currency),
    due: f.dueDate,
    days: String(Math.abs(f.daysOverdue)),
  };
  const t = REMINDER_TEMPLATES[tone];
  return { subject: fillCopy(t.subject, values), body: fillCopy(t.body, values) };
}

// ---------------------------------------------------------------- payment pattern ("usually pays 4 days late")

/** From settled invoices (due date, settled date): average days late, on-time share and its label. */
export function paymentPattern(history: readonly { due_date: string; settled_on: string }[], minSample = 3): PaymentPattern {
  if (history.length < minSample) {
    return { kind: "not_enough_history", label: PATTERN_LABELS.not_enough_history, sample_size: history.length, average_days_late: null, on_time_share: null };
  }
  const late = history.map((h) => daysBetween(h.due_date, h.settled_on));
  const avg = D.round(D.div(late.reduce((a, b) => a + b, 0), late.length, 4), 1);
  const onTime = D.round(D.div(late.filter((d) => d <= 0).length, late.length, 4), 2);
  const days = Math.round(Number(avg));
  const kind = Math.abs(days) <= 1 ? "on_time" : days > 0 ? "late" : "early";
  return {
    kind,
    label: fillCopy(PATTERN_LABELS[kind], { days: Math.abs(days) }),
    sample_size: history.length,
    average_days_late: avg,
    on_time_share: onTime,
  };
}

// ---------------------------------------------------------------- view models

export interface InvoiceRowVM {
  id: string;
  ref: string | null;
  customer: string | null;
  status: InvoiceStatus;
  statusLabel: string;
  tone: StatusTone;
  currency: string;
  total: string | null;
  outstanding: string | null;
  dueDate: string;
  daysOverdue: number;
  hidden: boolean;
}

export function invoiceRow(inv: Invoice): InvoiceRowVM {
  return {
    id: inv.id,
    ref: inv.ref,
    customer: inv.customer_name,
    status: inv.status,
    statusLabel: inv.status_label,
    tone: invoiceTone(inv),
    currency: inv.currency,
    total: inv.adjusted_total ?? inv.total_amount,
    outstanding: inv.outstanding_amount,
    dueDate: inv.due_date,
    daysOverdue: inv.days_overdue,
    hidden: !inv.amounts_visible,
  };
}

/** True when a date string is a valid YYYY-MM-DD (forms). */
export const validDate = isIsoDate;
