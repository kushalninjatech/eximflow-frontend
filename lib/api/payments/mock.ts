// Mock adapter state for Payments. Module-level so mutations show up across queries.
import { ApiError } from "@/lib/api/core/errors";
import { DAY, fromNow, mockNotFound } from "@/lib/api/core/mock";
import type { Group } from "@/lib/api/core/types";
import { BUCKETS, TERMS_ORDER, bucketFor, daysOverdue } from "./ageing";
import { BUYER_PATTERNS, INVOICE_SEEDS, IN_PACK, REPORTING_CURRENCY, incentivesFixture, realisationFixture, remindersFixture } from "./fixtures";
import { compareMoney, convertMoney, isZero, subtractMoney, sumMoney } from "./money";
import type {
  IncentivesResponse,
  InvoiceQuery,
  InvoiceRow,
  InvoicesPage,
  PaymentReminder,
  PaymentsSummary,
  RealisationResponse,
  RealisationRow,
  RecordPaymentInput,
  ViewPreference,
} from "./types";

interface StoredInvoice {
  id: string;
  number: string;
  buyer: string;
  shipment_ref: string;
  terms: InvoiceRow["terms"];
  amount: InvoiceRow["amount"];
  reporting_amount: InvoiceRow["reporting_amount"];
  fx?: InvoiceRow["fx"];
  issued_at: string;
  due_at: string;
}

interface State {
  invoices: StoredInvoice[];
  reminders: PaymentReminder[];
  realisation: RealisationRow[];
  preference: ViewPreference;
}

export const DEFAULT_PREFERENCE: ViewPreference = { layout: "list", group_by: "ageing", show_empty: false };
const PREF_KEY = "pref:payments";

function initialState(): State {
  return {
    invoices: INVOICE_SEEDS.map((s) => ({
      id: s.id,
      number: s.number,
      buyer: s.buyer,
      shipment_ref: s.shipment_ref,
      terms: s.terms,
      amount: s.amount,
      reporting_amount: s.converted?.amount ?? s.amount,
      fx: s.converted ? { rate: s.converted.rate, as_of: fromNow(-DAY) } : undefined,
      issued_at: fromNow(-s.issued_days_ago * DAY),
      due_at: fromNow(s.due_in_days * DAY),
    })),
    reminders: remindersFixture(),
    realisation: realisationFixture(),
    preference: DEFAULT_PREFERENCE,
  };
}

let state: State = initialState();

/** Tests only: back to the seeded fixtures. */
export function resetPaymentsMock() {
  state = initialState();
}

export function initials(name: string): string {
  return name
    .split(/[ .·&]+/)
    .filter((w) => /^[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function toRow(inv: StoredInvoice, now: number): InvoiceRow {
  const days = daysOverdue(inv.due_at, now);
  return {
    id: inv.id,
    number: inv.number,
    buyer: { id: slug(inv.buyer), name: inv.buyer, initials: initials(inv.buyer) },
    shipment_ref: inv.shipment_ref,
    terms: inv.terms,
    amount: inv.amount,
    reporting_amount: inv.reporting_amount,
    fx: inv.fx,
    issued_at: inv.issued_at,
    due_at: inv.due_at,
    bucket: bucketFor(days),
    days_overdue: Math.max(0, days),
    buyer_pattern: BUYER_PATTERNS[inv.buyer],
  };
}

function rows(now = Date.now()): InvoiceRow[] {
  return state.invoices.map((i) => toRow(i, now)).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
}

function group(items: InvoiceRow[], key: string, label: string): Group<InvoiceRow> {
  return { key, label, count: items.length, sum: sumMoney(items.map((i) => i.reporting_amount), REPORTING_CURRENCY), items };
}

export function getSummary(now = Date.now()): PaymentsSummary {
  const all = rows(now);
  const overdue = all.filter((r) => r.bucket !== "not_due");
  const incentives = incentivesFixture();
  return {
    reporting_currency: REPORTING_CURRENCY,
    outstanding: {
      amount: sumMoney(all.map((r) => r.reporting_amount), REPORTING_CURRENCY),
      invoices: all.length,
      buyers: new Set(all.map((r) => r.buyer.name)).size,
    },
    overdue: {
      amount: sumMoney(overdue.map((r) => r.reporting_amount), REPORTING_CURRENCY),
      invoices: overdue.length,
      oldest_days: overdue.reduce((m, r) => Math.max(m, r.days_overdue), 0),
    },
    awaiting_certificate: { count: state.realisation.filter((r) => r.completed === 2).length },
    incentives_due: {
      // every programme in this pack pays out in INR, so they can be summed exactly
      amount: sumMoney(incentives.map((p) => p.due), "INR"),
      programs: ["RoDTEP", "drawback", "IGST refund"],
      shipping_bills: incentives.reduce((n, p) => n + p.done.count + p.pending.count + p.issues.count, 0),
    },
    ageing: BUCKETS.map((b) => {
      const inBucket = all.filter((r) => r.bucket === b.key);
      return { key: b.key, label: b.label, count: inBucket.length, amount: sumMoney(inBucket.map((r) => r.reporting_amount), REPORTING_CURRENCY) };
    }),
    pack: IN_PACK,
  };
}

export function getInvoices(q: InvoiceQuery, now = Date.now()): InvoicesPage {
  const universe = rows(now);
  const filtered = universe.filter(
    (r) => (q.bucket === "all" || r.bucket === q.bucket) && (!q.buyer || r.buyer.name === q.buyer) && (!q.terms || r.terms === q.terms),
  );
  let groups: Group<InvoiceRow>[];
  if (q.group_by === "ageing") {
    groups = BUCKETS.map((b) => group(filtered.filter((r) => r.bucket === b.key), b.key, b.label));
  } else if (q.group_by === "buyer") {
    const buyers = [...new Set(universe.map((r) => r.buyer.name))].sort((a, b) => a.localeCompare(b));
    groups = buyers.map((name) => group(filtered.filter((r) => r.buyer.name === name), name, name));
  } else {
    const terms = TERMS_ORDER.filter((t) => universe.some((r) => r.terms === t));
    groups = terms.map((t) => group(filtered.filter((r) => r.terms === t), t, t));
  }
  return { groups: q.include_empty ? groups : groups.filter((g) => g.count > 0), total: filtered.length };
}

export function getReminders(): PaymentReminder[] {
  const open = new Set(state.invoices.map((i) => i.id));
  return state.reminders.filter((r) => open.has(r.invoice_id));
}

function findReminder(id: string): PaymentReminder {
  return state.reminders.find((r) => r.id === id) ?? mockNotFound("Reminder");
}

/** Resolves the reminder's pending approval. The outbox sends it; nothing is sent from here. */
export function approveReminder(id: string, edits?: { body: string }): PaymentReminder {
  const r = findReminder(id);
  if (r.status === "approved") throw new ApiError({ title: "Conflict", status: 409, detail: "This reminder is already approved" });
  if (edits?.body !== undefined) {
    if (!edits.body.trim()) throw new ApiError({ title: "Invalid", status: 422, detail: "The reminder can’t be empty" });
    r.body = edits.body;
    r.edited = true;
  }
  r.status = "approved";
  return r;
}

export function snoozeReminder(id: string, days: number): PaymentReminder {
  const r = findReminder(id);
  r.status = "snoozed";
  r.snoozed_until = fromNow(days * DAY);
  return r;
}

export function getRealisation(): RealisationResponse {
  return { pack: IN_PACK, items: state.realisation };
}

/** A person approved the drafted filing; the certificate moves to "filed". */
export function fileCertificate(id: string): RealisationRow {
  const r = state.realisation.find((x) => x.id === id) ?? mockNotFound("Realisation record");
  if (!r.can_file) throw new ApiError({ title: "Conflict", status: 409, detail: `This ${IN_PACK.certificate} can’t be filed yet` });
  r.completed = 3;
  r.can_file = false;
  r.next = { text: `Filed just now · waiting on ${IN_PACK.authority}`, tone: "ok" };
  return r;
}

export function getIncentives(): IncentivesResponse {
  return { pack: IN_PACK, programs: incentivesFixture() };
}

export function recordPayment(input: RecordPaymentInput): { invoice_id: string; settled: boolean } {
  const inv = state.invoices.find((i) => i.id === input.invoice_id) ?? mockNotFound("Invoice");
  if (input.amount.currency !== inv.amount.currency) {
    throw new ApiError({ title: "Invalid", status: 422, detail: `This invoice is in ${inv.amount.currency}` });
  }
  if (compareMoney(input.amount, inv.amount) > 0) {
    throw new ApiError({ title: "Invalid", status: 422, detail: "That is more than the amount outstanding" });
  }
  const left = subtractMoney(inv.amount, input.amount);
  const settled = isZero(left);
  if (settled) {
    state.invoices = state.invoices.filter((i) => i.id !== inv.id);
  } else {
    inv.amount = left;
    inv.reporting_amount = inv.fx ? convertMoney(left, inv.fx.rate, REPORTING_CURRENCY) : left;
  }
  state.realisation = [
    {
      id: `rl-${inv.id}-${state.realisation.length}`,
      invoice_id: inv.id,
      invoice_number: inv.number,
      buyer: inv.buyer,
      received: input.amount,
      completed: 1,
      next: { text: `${IN_PACK.bank_advice} expected from bank`, tone: "neutral" },
      can_file: false,
    },
    ...state.realisation,
  ];
  return { invoice_id: inv.id, settled };
}

export function exportInvoices(): { count: number } {
  return { count: state.invoices.length };
}

export function getPreference(): ViewPreference {
  try {
    const raw = window.localStorage.getItem(PREF_KEY);
    if (raw) return { ...DEFAULT_PREFERENCE, ...(JSON.parse(raw) as Partial<ViewPreference>) };
  } catch {
    // storage unavailable: fall back to memory
  }
  return state.preference;
}

export function savePreference(p: ViewPreference): ViewPreference {
  state.preference = p;
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {
    // storage unavailable: memory only
  }
  return p;
}
