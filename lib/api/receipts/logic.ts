/**
 * Receipt rules (backend `payment_service.py`, `services/payments/matching.py`, `statements.py`): recording checks,
 * the allocation plan with its guards, ranked match suggestions, and bank statement parsing. Exact decimals only.
 */
import * as D from "@/lib/api/payments/decimal";
import { isIsoDate } from "@/lib/api/payments/dates";
import { MATCH_KIND_LABELS, MATCH_REASONS, fillCopy } from "@/lib/api/payments/copy";
import { chargesBand, findRate, fmtMoney, problem, type ChargesSettings, type ChosenRate, type RateRow, type RuleProblem } from "@/lib/api/payments/logic";
import type { AllocateRequest, MatchKind, PaymentCreate, Suggestion, SuggestionLine } from "./api";

const CURRENCY = /^[A-Z]{3}$/;

// ---------------------------------------------------------------- RCP-02 record

/** What the server checks when recording a payment (before duplicates and auto-apply). */
export function receiptProblem(body: PaymentCreate): RuleProblem | null {
  const amount = String(body.amount);
  if (!CURRENCY.test(body.currency)) return problem("amount_precision", { currency: body.currency }, "currency");
  if (!D.isPositiveAmount(amount)) return problem("amount_not_positive", undefined, "amount");
  if (!D.fitsMinorUnit(amount, body.currency)) return problem("amount_precision", { currency: body.currency }, "amount");
  if (body.bank_charges !== undefined && body.bank_charges !== null) {
    const c = String(body.bank_charges);
    if (!D.isDecimal(c) || D.isNegative(c) || !D.fitsMinorUnit(c, body.currency)) return problem("amount_precision", { currency: body.currency }, "bank_charges");
  }
  if (!isIsoDate(body.value_date)) return problem("fx_incomplete", undefined, "value_date");
  const conv = [body.converted_amount, body.converted_currency, body.fx_rate, body.fx_rate_date];
  if (conv.some((v) => v !== undefined && v !== null && v !== "")) {
    if (conv.some((v) => v === undefined || v === null || v === "")) return problem("fx_incomplete", undefined, "fx_rate");
    const to = body.converted_currency!;
    if (!CURRENCY.test(to)) return problem("amount_precision", { currency: to }, "converted_currency");
    if (to === body.currency) return problem("fx_same_currency", undefined, "converted_currency");
    const converted = String(body.converted_amount);
    if (!D.fitsMinorUnit(converted, to)) return problem("amount_precision", { currency: to }, "converted_amount");
    const expected = D.convert(amount, String(body.fx_rate), to);
    if (D.gt(D.abs(D.sub(expected, converted)), D.quantum(to))) return problem("fx_inconsistent", undefined, "converted_amount");
  }
  return null;
}

/** The converted amount a form should propose for an amount and rate. */
export function suggestConverted(amount: string, rate: string, to: string): string | null {
  if (!D.isPositiveAmount(amount) || !D.isPositiveAmount(rate)) return null;
  return D.convert(amount, rate, to);
}

/** The duplicate key: same bank reference (punctuation-insensitive), amount, currency and value date. */
export function dedupeKey(p: { bank_reference?: string | null; amount: string | number; currency: string; value_date: string }): string | null {
  const ref = (p.bank_reference ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!ref) return null;
  return `${ref}|${D.normalize(String(p.amount))}|${p.currency}|${p.value_date}`;
}

// ---------------------------------------------------------------- RCP-03 allocate

export interface AllocInvoice {
  id: string;
  ref: string | null;
  status: string;
  currency: string;
  outstanding: string;
  customer_id: string;
  customer_name?: string | null;
  due_date: string;
  issue_date?: string;
  buyer_reference?: string | null;
  pi_number?: string | null;
}

export interface AllocPayment {
  currency: string;
  amount: string;
  allocated_amount: string;
  value_date: string;
  bank_charges: string | null;
}

export interface PlannedLine {
  invoice_id: string;
  amount: string;
  invoice_amount: string;
  bank_charges: string;
  rate: ChosenRate | null;
}

export type AllocationPlan = { ok: true; lines: PlannedLine[]; total: string } | { ok: false; problem: RuleProblem; line?: number };

const OPEN = new Set(["open", "partially_paid"]);

/**
 * Validate allocation lines exactly like the server and compute each line's invoice amount (converted at the
 * recorded rate when currencies differ). The first broken rule wins, in the server's order.
 */
export function planAllocation(
  payment: AllocPayment,
  req: AllocateRequest,
  invoices: ReadonlyMap<string, AllocInvoice>,
  rates: readonly RateRow[],
  settings: ChargesSettings,
): AllocationPlan {
  const left = D.sub(payment.amount, payment.allocated_amount);
  if (!D.isPositive(left)) return { ok: false, problem: problem("nothing_left", undefined, undefined, 409) };
  if (!req.lines.length) return { ok: false, problem: problem("amount_not_positive", undefined, "lines") };
  for (const [i, l] of req.lines.entries()) {
    const a = String(l.amount);
    if (!D.isDecimal(a) || !D.fitsMinorUnit(a, payment.currency)) return { ok: false, problem: problem("allocation_currency", { currency: payment.currency }, `lines.${i}.amount`), line: i };
    if (!D.isPositive(a)) return { ok: false, problem: problem("amount_not_positive", undefined, `lines.${i}.amount`), line: i };
  }
  const total = D.sum(req.lines.map((l) => String(l.amount)));
  if (D.gt(total, left)) return { ok: false, problem: problem("allocation_exceeds_payment", undefined, "lines") };
  const seen = new Set<string>();
  for (const [i, l] of req.lines.entries()) {
    if (seen.has(l.invoice_id)) return { ok: false, problem: problem("allocation_duplicate_invoice", undefined, `lines.${i}.invoice_id`), line: i };
    seen.add(l.invoice_id);
    if (!invoices.has(l.invoice_id)) return { ok: false, problem: { key: "invoice_not_found", status: 422, field: `lines.${i}.invoice_id` }, line: i };
  }
  const lines: PlannedLine[] = [];
  for (const [i, l] of req.lines.entries()) {
    const inv = invoices.get(l.invoice_id)!;
    const ref = inv.ref ?? "";
    if (!OPEN.has(inv.status)) return { ok: false, problem: problem("allocation_invoice_closed", { invoice: ref }, undefined, 409), line: i };
    const amount = String(l.amount);
    let rate: ChosenRate | null = null;
    let invoiceAmount = amount;
    if (inv.currency !== payment.currency) {
      const pinned = l.fx_rate_id ? rates.filter((r) => r.id === l.fx_rate_id) : rates;
      rate = findRate(pinned, payment.currency, inv.currency, payment.value_date, { maxAgeDays: l.fx_rate_id ? 3650 : undefined });
      if (!rate) return { ok: false, problem: problem("allocation_needs_rate", { invoice: ref, from: payment.currency, to: inv.currency, date: payment.value_date }, `lines.${i}.fx_rate_id`), line: i };
      invoiceAmount = D.convert(amount, rate.rate, inv.currency);
    }
    const charges = l.bank_charges === undefined || l.bank_charges === null ? "0" : String(l.bank_charges);
    if (!D.isDecimal(charges) || D.isNegative(charges) || !D.fitsMinorUnit(charges, inv.currency)) return { ok: false, problem: problem("amount_precision", { currency: inv.currency }, `lines.${i}.bank_charges`), line: i };
    let band = chargesBand(inv.outstanding, inv.currency, settings);
    if (payment.bank_charges !== null) {
      const reported = rate ? D.convert(payment.bank_charges, rate.rate, inv.currency) : payment.bank_charges;
      band = D.max(band, reported);
    }
    if (D.gt(charges, band)) return { ok: false, problem: problem("allocation_charges_too_high", { charges: fmtMoney(charges, inv.currency), invoice: ref }, `lines.${i}.bank_charges`), line: i };
    if (!D.isPositive(invoiceAmount) || D.gt(D.add(invoiceAmount, charges), inv.outstanding)) return { ok: false, problem: problem("allocation_exceeds_invoice", { invoice: ref }, `lines.${i}.amount`), line: i };
    lines.push({ invoice_id: inv.id, amount: D.roundMoney(amount, payment.currency), invoice_amount: D.roundMoney(invoiceAmount, inv.currency), bank_charges: D.roundMoney(charges, inv.currency), rate });
  }
  return { ok: true, lines, total: D.roundMoney(total, payment.currency) };
}

/** RCP-03 running bar: what is left on the payment after the lines typed so far (invalid lines count as 0). */
export function leftAfter(payment: AllocPayment, lines: readonly { amount: string | number }[]): string {
  const typed = D.sum(lines.map((l) => (D.isDecimal(String(l.amount)) ? String(l.amount) : "0")));
  return D.roundMoney(D.sub(D.sub(payment.amount, payment.allocated_amount), typed), payment.currency);
}

// ---------------------------------------------------------------- suggestions (matching)

export interface MatchSettings extends ChargesSettings {
  auto_apply_min_confidence: string;
  auto_apply_max_amount: string | null;
  auto_apply_currency: string | null;
}

export interface MatchPayment extends AllocPayment {
  id: string;
  payer_party_id: string | null;
  payer_name: string | null;
  remitter_text: string | null;
  bank_reference: string | null;
}

const BASE: Record<MatchKind, string> = {
  exact: "0.45",
  bank_charges: "0.40",
  multi_invoice: "0.35",
  partial: "0.20",
  overpayment: "0.20",
  currency_mismatch: "0.05",
};
const KIND_RANK: MatchKind[] = ["exact", "bank_charges", "multi_invoice", "partial", "overpayment", "currency_mismatch"];
const W_REFERENCE = "0.35";
const W_REFERENCE_TAIL = "0.15";
const W_BUYER = "0.15";
const W_PAYER_NAME = "0.10";
const W_OTHER_BUYER = "-0.25";
const W_FX = "-0.05";
const CAP_DUPLICATE = "0.30";
const MAX_SUGGESTIONS = 5;

const alnum = (s: string | null | undefined) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const words = (s: string | null | undefined) =>
  (s ?? "")
    .toUpperCase()
    .replace(/\b(LTD|LLC|GMBH|INC|JSC|LTDA|KK|PLC|SA|SAS|BV|CO|CORP|LIMITED|COMPANY|THE)\b/g, " ")
    .replace(/[^A-Z0-9 ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2);

function referenceHit(inv: AllocInvoice, haystack: string): { code: "reference_match"; reference: string; weight: string } | null {
  if (!haystack) return null;
  for (const r of [inv.ref, inv.pi_number, inv.buyer_reference]) {
    const n = alnum(r);
    if (n.length >= 4 && haystack.includes(n)) return { code: "reference_match", reference: r!, weight: W_REFERENCE };
  }
  const tail = /(\d{3,})\D*$/.exec(inv.ref ?? "")?.[1]?.replace(/^0+(?=\d{3})/, "");
  if (tail && new RegExp(`(^|\\D)0*${tail}(\\D|$)`).test(haystack.replace(/[A-Z]/g, " "))) return { code: "reference_match", reference: inv.ref!, weight: W_REFERENCE_TAIL };
  return null;
}

function nameLooksLike(payer: string | null, customer: string | null | undefined): boolean {
  const a = new Set(words(payer));
  const b = words(customer);
  return b.length > 0 && b.some((w) => a.has(w));
}

interface Scored {
  kind: MatchKind;
  lines: SuggestionLine[];
  reasons: { code: string; label: string }[];
  warnings: { code: string; label: string }[];
  confidence: string;
  allocatable: boolean;
  unallocated: string;
}

function clampConfidence(v: string): string {
  return D.round(D.min(D.max(v, "0"), "0.99"), 4);
}

/**
 * Ranked suggestions for a payment against open invoices: exact, short by bank charges, part payment,
 * overpayment, several invoices of one customer, or a different currency without a rate (shown, not allocatable).
 * Signals: amount, reference in the remittance text, payer = customer, FX. A duplicate bank reference caps
 * confidence. Pure and deterministic.
 */
export function suggestMatches(
  payment: MatchPayment,
  openInvoices: readonly AllocInvoice[],
  rates: readonly RateRow[],
  settings: MatchSettings,
  opts: { duplicateReference?: boolean } = {},
): Suggestion[] {
  const left = D.sub(payment.amount, payment.allocated_amount);
  if (!D.isPositive(left)) return [];
  const haystack = alnum(`${payment.remitter_text ?? ""} ${payment.bank_reference ?? ""}`);
  const candidates = openInvoices.filter((i) => OPEN.has(i.status) && D.isPositive(i.outstanding));
  const out: Scored[] = [];

  const signals = (inv: AllocInvoice) => {
    const reasons: { code: string; label: string }[] = [];
    const warnings: { code: string; label: string }[] = [];
    let score = "0";
    const ref = referenceHit(inv, haystack);
    if (ref) {
      score = D.add(score, ref.weight);
      reasons.push({ code: ref.code, label: fillCopy(MATCH_REASONS.reference_match, { reference: ref.reference }) });
    }
    const buyer = inv.customer_name ?? "";
    if (payment.payer_party_id && payment.payer_party_id === inv.customer_id) {
      score = D.add(score, W_BUYER);
      reasons.push({ code: "buyer_match", label: fillCopy(MATCH_REASONS.buyer_match, { buyer }) });
    } else if (payment.payer_party_id && payment.payer_party_id !== inv.customer_id) {
      score = D.add(score, W_OTHER_BUYER);
      warnings.push({ code: "other_buyer", label: fillCopy(MATCH_REASONS.other_buyer, { buyer }) });
    } else if (nameLooksLike(payment.payer_name ?? payment.remitter_text, inv.customer_name)) {
      score = D.add(score, W_PAYER_NAME);
      reasons.push({ code: "payer_name_match", label: fillCopy(MATCH_REASONS.payer_name_match, { buyer }) });
    }
    return { score, reasons, warnings };
  };

  const line = (inv: AllocInvoice, amount: string, invoiceAmount: string, charges: string, rate: ChosenRate | null): SuggestionLine => ({
    invoice_id: inv.id,
    invoice_ref: inv.ref ?? "",
    invoice_currency: inv.currency,
    amount: D.roundMoney(amount, payment.currency),
    invoice_amount: D.roundMoney(invoiceAmount, inv.currency),
    bank_charges: D.roundMoney(charges, inv.currency),
    fx_rate: rate?.rate ?? null,
    fx_rate_date: rate?.rate_date ?? null,
    fx_rate_id: rate?.id ?? null,
  });

  for (const inv of candidates) {
    const s = signals(inv);
    let rate: ChosenRate | null = null;
    if (inv.currency !== payment.currency) {
      rate = findRate(rates, payment.currency, inv.currency, payment.value_date);
      if (!rate) {
        out.push({
          kind: "currency_mismatch",
          lines: [line(inv, "0", "0", "0", null)],
          reasons: s.reasons,
          warnings: [...s.warnings, { code: "no_fx_rate", label: fillCopy(MATCH_REASONS.no_fx_rate, { from: payment.currency, to: inv.currency }) }],
          confidence: clampConfidence(D.add(BASE.currency_mismatch, s.score)),
          allocatable: false,
          unallocated: left,
        });
        continue;
      }
      s.score = D.add(s.score, W_FX);
      s.reasons.push({ code: "fx_converted", label: fillCopy(MATCH_REASONS.fx_converted, { from: payment.currency, to: inv.currency }) });
    }
    const converted = rate ? D.convert(left, rate.rate, inv.currency) : left;
    const diff = D.sub(inv.outstanding, converted);
    const band = chargesBand(inv.outstanding, inv.currency, settings);
    let kind: MatchKind;
    let l: SuggestionLine;
    let unallocated = "0";
    if (D.isZero(diff)) {
      kind = "exact";
      s.reasons.unshift({ code: "amount_exact", label: MATCH_REASONS.amount_exact });
      l = line(inv, left, converted, "0", rate);
    } else if (D.isPositive(diff) && D.lte(diff, band)) {
      kind = "bank_charges";
      s.reasons.unshift({ code: "short_bank_charges", label: fillCopy(MATCH_REASONS.short_bank_charges, { shortfall: fmtMoney(diff, inv.currency) }) });
      l = line(inv, left, converted, diff, rate);
    } else if (D.isPositive(diff)) {
      kind = "partial";
      s.reasons.unshift({ code: "partial_payment", label: fillCopy(MATCH_REASONS.partial_payment, { remaining: fmtMoney(diff, inv.currency) }) });
      l = line(inv, left, converted, "0", rate);
    } else {
      kind = "overpayment";
      const pay = rate ? D.convertBack(inv.outstanding, rate.rate, payment.currency) : inv.outstanding;
      unallocated = D.sub(left, pay);
      s.reasons.unshift({ code: "overpayment", label: fillCopy(MATCH_REASONS.overpayment, { excess: fmtMoney(unallocated, payment.currency) }) });
      l = line(inv, pay, inv.outstanding, "0", rate);
    }
    out.push({ kind, lines: [l], reasons: s.reasons, warnings: s.warnings, confidence: clampConfidence(D.add(BASE[kind], s.score)), allocatable: true, unallocated });
  }

  // Several invoices of one customer whose sum matches (exactly, or short within the newest invoice's band).
  const sameCurrency = candidates.filter((i) => i.currency === payment.currency);
  const byCustomer = new Map<string, AllocInvoice[]>();
  for (const i of sameCurrency) {
    if (payment.payer_party_id && i.customer_id !== payment.payer_party_id) continue;
    byCustomer.set(i.customer_id, [...(byCustomer.get(i.customer_id) ?? []), i]);
  }
  for (const list of byCustomer.values()) {
    const pool = [...list].sort((a, b) => (b.due_date > a.due_date ? 1 : -1)).slice(0, 8);
    for (const combo of combinations(pool, 2, 4)) {
      const sum = D.sum(combo.map((i) => i.outstanding));
      const ordered = [...combo].sort((a, b) => (a.due_date < b.due_date ? -1 : 1));
      const newest = ordered[ordered.length - 1];
      const short = D.sub(sum, left);
      if (D.isNegative(short)) continue;
      if (D.gt(short, chargesBand(newest.outstanding, newest.currency, settings))) continue;
      const lines = ordered.map((i) => (i === newest ? line(i, D.sub(i.outstanding, short), D.sub(i.outstanding, short), short, null) : line(i, i.outstanding, i.outstanding, "0", null)));
      const s = signals(newest);
      const refs = ordered.filter((i) => referenceHit(i, haystack)).length;
      const reasons = [{ code: "several_invoices", label: fillCopy(MATCH_REASONS.several_invoices, { count: combo.length }) }, ...s.reasons.filter((r) => r.code !== "reference_match")];
      let score = D.add(BASE.multi_invoice, s.score);
      if (refs > 0 && !s.reasons.some((r) => r.code === "reference_match")) score = D.add(score, W_REFERENCE_TAIL);
      if (!D.isZero(short)) reasons.push({ code: "short_bank_charges", label: fillCopy(MATCH_REASONS.short_bank_charges, { shortfall: fmtMoney(short, newest.currency) }) });
      out.push({ kind: "multi_invoice", lines, reasons, warnings: s.warnings, confidence: clampConfidence(score), allocatable: true, unallocated: "0" });
    }
  }

  const ranked = out
    .map((s) => {
      if (!opts.duplicateReference) return s;
      return {
        ...s,
        confidence: D.min(s.confidence, CAP_DUPLICATE),
        warnings: [...s.warnings, { code: "duplicate_reference", label: MATCH_REASONS.duplicate_reference }],
      };
    })
    .sort((a, b) => D.cmp(b.confidence, a.confidence) || KIND_RANK.indexOf(a.kind) - KIND_RANK.indexOf(b.kind))
    .slice(0, MAX_SUGGESTIONS);

  return ranked.map((s) => ({
    kind: s.kind,
    kind_label: MATCH_KIND_LABELS[s.kind],
    confidence: s.confidence,
    lines: s.lines,
    reasons: s.reasons,
    warnings: s.warnings,
    allocatable: s.allocatable,
    unallocated: D.roundMoney(s.unallocated, payment.currency),
    auto_apply_eligible: s.allocatable && autoApplyEligible(s.kind, s.confidence, left, payment.currency, settings, !!opts.duplicateReference),
  }));
}

/** Whether a suggestion may be applied without a person (the tenant's threshold; exact or bank-charges only). */
export function autoApplyEligible(kind: MatchKind, confidence: string, amount: string, currency: string, s: MatchSettings, duplicate = false): boolean {
  if (duplicate || (kind !== "exact" && kind !== "bank_charges")) return false;
  if (D.lt(confidence, s.auto_apply_min_confidence)) return false;
  if (s.auto_apply_currency && s.auto_apply_currency !== currency) return false;
  if (s.auto_apply_max_amount && D.gt(amount, s.auto_apply_max_amount)) return false;
  return true;
}

function* combinations<T>(items: readonly T[], minSize: number, maxSize: number): Generator<T[]> {
  const n = items.length;
  function* rec(start: number, acc: T[]): Generator<T[]> {
    if (acc.length >= minSize) yield acc;
    if (acc.length === maxSize) return;
    for (let i = start; i < n; i++) yield* rec(i + 1, [...acc, items[i]]);
  }
  yield* rec(0, []);
}

/** The allocation request a suggestion turns into. */
export function suggestionToRequest(s: Suggestion): AllocateRequest {
  return {
    confidence: s.confidence,
    lines: s.lines.map((l) => ({ invoice_id: l.invoice_id, amount: l.amount, bank_charges: l.bank_charges, fx_rate_id: l.fx_rate_id })),
  };
}

// ---------------------------------------------------------------- statements (CSV)

export interface StatementRow {
  line_no: number;
  body: PaymentCreate;
}

export interface ParsedStatement {
  format: "csv";
  rows: StatementRow[];
  issues: { line_no: number; code: string; detail: string }[];
  skipped_debits: number;
}

const COLUMN_ALIASES: Record<string, readonly string[]> = {
  value_date: ["value date", "date", "value_date", "booking date", "transaction date"],
  amount: ["amount", "credit", "credit amount", "deposit"],
  debit: ["debit", "debit amount", "withdrawal"],
  currency: ["currency", "ccy"],
  bank_reference: ["reference", "bank reference", "ref", "utr", "transaction id"],
  remitter_text: ["remitter", "description", "narrative", "details", "remitter name", "particulars"],
};

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

/** DD/MM/YYYY, YYYY-MM-DD or DD-MM-YYYY → YYYY-MM-DD. */
function parseDate(s: string): string | null {
  if (isIsoDate(s)) return s;
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(s);
  if (!m) return null;
  const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  return isIsoDate(iso) ? iso : null;
}

/**
 * Read a CSV bank statement: one receipt per incoming line (debits skipped). Headers are matched by common names
 * (date, amount/credit, debit, currency, reference, remitter/description); amounts may use grouping commas.
 */
export function parseStatementCsv(text: string, defaultCurrency?: string | null): ParsedStatement | RuleProblem {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return problem("statement_empty");
  const header = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const col: Partial<Record<keyof typeof COLUMN_ALIASES, number>> = {};
  for (const [key, aliases] of Object.entries(COLUMN_ALIASES)) {
    const at = header.findIndex((h) => aliases.includes(h));
    if (at >= 0) col[key as keyof typeof COLUMN_ALIASES] = at;
  }
  if (col.value_date === undefined || col.amount === undefined) return problem("statement_unreadable", { detail: "it needs a date and an amount column" });
  const rows: StatementRow[] = [];
  const issues: ParsedStatement["issues"] = [];
  let skipped = 0;
  for (let i = 1; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    const line_no = i + 1;
    const date = parseDate(cells[col.value_date] ?? "");
    const rawAmount = D.parseAmountInput(cells[col.amount] ?? "");
    const rawDebit = col.debit !== undefined ? D.parseAmountInput(cells[col.debit] ?? "") : null;
    if (rawDebit && D.isPositive(rawDebit) && (!rawAmount || D.isZero(rawAmount))) {
      skipped += 1;
      continue;
    }
    if (!date) {
      issues.push({ line_no, code: "bad_date", detail: `Line ${line_no}: the date isn't readable.` });
      continue;
    }
    if (!rawAmount) {
      issues.push({ line_no, code: "bad_amount", detail: `Line ${line_no}: the amount isn't readable.` });
      continue;
    }
    if (!D.isPositive(rawAmount)) {
      skipped += 1;
      continue;
    }
    const currency = (col.currency !== undefined ? cells[col.currency] : "")?.toUpperCase() || defaultCurrency?.toUpperCase() || "";
    if (!CURRENCY.test(currency)) {
      issues.push({ line_no, code: "no_currency", detail: `Line ${line_no}: no currency; choose one for the statement.` });
      continue;
    }
    if (!D.fitsMinorUnit(rawAmount, currency)) {
      issues.push({ line_no, code: "amount_precision", detail: `Line ${line_no}: ${currency} amounts can't have that many decimal places.` });
      continue;
    }
    rows.push({
      line_no,
      body: {
        amount: D.roundMoney(rawAmount, currency),
        currency,
        value_date: date,
        bank_reference: (col.bank_reference !== undefined ? cells[col.bank_reference] : null) || null,
        remitter_text: (col.remitter_text !== undefined ? cells[col.remitter_text] : null) || null,
        source: "statement_line",
      },
    });
  }
  if (!rows.length && !issues.length) return problem("statement_empty");
  return { format: "csv", rows, issues, skipped_debits: skipped };
}

// ---------------------------------------------------------------- view models

/** Share of a payment already matched, as a percentage with no decimals (for the progress ring). */
export function matchedShare(p: { amount: string; allocated_amount: string }): number {
  return Number(D.share(p.allocated_amount, p.amount, 0));
}
