/**
 * Credit limits and exposure (PTY-11, PTY-03e; P1, endpoints not in openapi.json yet). Exact decimals only.
 * - A limit is active from `valid_from` to `valid_to` (inclusive, dates in the workspace's calendar); a newer
 *   limit that starts supersedes the older one. Only one active limit per party at a time.
 * - Exposure = open sales-order value + receivables (not yet paid), in the limit's currency.
 * - Near the limit at ≥ 80% use; over the limit above 100%. A sales order that would go over needs approval
 *   (SO-08 reads the same exposure).
 */
import { addDecimals, compareDecimal, isPositive, percentOf, subtractDecimal, toCurrencyAmount } from "./decimal";
import type { Money } from "@/lib/api/core/types";
import type { CreditLimitStatus, ExposureStatus, PartyCreditLimit, PartyCreditLimitCreate, PartyExposure } from "../types";

export const NEAR_LIMIT_PCT = "80";

/** "YYYY-MM-DD" of an instant, UTC (fixtures and tests); screens pass the workspace's today. */
export function today(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function limitStatus(l: Pick<PartyCreditLimit, "valid_from" | "valid_to" | "status">, on: string): CreditLimitStatus {
  if (l.status === "superseded") return "superseded";
  if (l.valid_from > on) return "scheduled";
  if (l.valid_to && l.valid_to < on) return "expired";
  return "active";
}

/** The limit in force on `on`: the latest-starting one whose validity covers the day. */
export function activeLimit<T extends Pick<PartyCreditLimit, "valid_from" | "valid_to" | "status">>(limits: readonly T[], on: string): T | null {
  return [...limits].filter((l) => limitStatus(l, on) === "active").sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0] ?? null;
}

export type CreditIssueCode = "amount_positive" | "currency_required" | "valid_from_required" | "valid_to_before_from" | "provider_required";
export interface CreditIssue {
  field: keyof PartyCreditLimitCreate;
  code: CreditIssueCode;
}

export function validateCreditLimit(input: Partial<PartyCreditLimitCreate>): CreditIssue[] {
  const issues: CreditIssue[] = [];
  if (!input.amount || !isPositive(String(input.amount))) issues.push({ field: "amount", code: "amount_positive" });
  if (!input.currency || !/^[A-Z]{3}$/.test(input.currency)) issues.push({ field: "currency", code: "currency_required" });
  if (!input.valid_from) issues.push({ field: "valid_from", code: "valid_from_required" });
  if (input.valid_from && input.valid_to && input.valid_to < input.valid_from) issues.push({ field: "valid_to", code: "valid_to_before_from" });
  if (input.source && input.source !== "internal" && !input.provider?.trim()) issues.push({ field: "provider", code: "provider_required" });
  return issues;
}

export const CREDIT_ISSUE_TEXT: Record<CreditIssueCode, string> = {
  amount_positive: "The limit must be more than zero.",
  currency_required: "Choose the currency.",
  valid_from_required: "Choose when the limit starts.",
  valid_to_before_from: "The end date is before the start date.",
  provider_required: "Name the insurer, agency or bank that set this limit.",
};

/**
 * Exposure against the active limit. Amounts in another currency than the limit's must be converted by the
 * caller first (the backend does it with the day's rate); they are ignored here, never mixed.
 */
export function computeExposure(input: {
  partyId: string;
  limit: Pick<PartyCreditLimit, "amount" | "currency"> | null;
  baseCurrency: string;
  openOrders: readonly Money[];
  receivables: readonly Money[];
  overdue: readonly Money[];
}): PartyExposure {
  const currency = input.limit?.currency ?? input.baseCurrency;
  const sum = (xs: readonly Money[]) => toCurrencyAmount(addDecimals(xs.filter((m) => m.currency === currency).map((m) => m.amount), 6), currency);
  const openOrders = sum(input.openOrders);
  const receivables = sum(input.receivables);
  const overdue = sum(input.overdue);
  const exposure = toCurrencyAmount(addDecimals([openOrders, receivables], 6), currency);
  const limitAmount = input.limit ? toCurrencyAmount(input.limit.amount, currency) : null;
  const available = limitAmount === null ? null : toCurrencyAmount(subtractDecimal(limitAmount, exposure, 6), currency);
  const pct = limitAmount === null ? null : percentOf(exposure, limitAmount, 2);
  let status: ExposureStatus = "no_limit";
  if (pct !== null) status = compareDecimal(pct, "100") > 0 ? "over" : compareDecimal(pct, NEAR_LIMIT_PCT) >= 0 ? "near" : "ok";
  const m = (amount: string): Money => ({ amount, currency });
  return {
    party_id: input.partyId,
    currency,
    limit: limitAmount === null ? null : m(limitAmount),
    open_orders: m(openOrders),
    receivables: m(receivables),
    overdue: m(overdue),
    exposure: m(exposure),
    available: available === null ? null : m(available),
    utilisation_pct: pct,
    status,
  };
}

/** Whether a new order of `amount` would take the party over its limit (SO-08 asks for approval then). */
export function wouldExceed(exposure: PartyExposure, amount: Money): boolean {
  if (!exposure.limit || !exposure.available || amount.currency !== exposure.currency) return false;
  return compareDecimal(amount.amount, exposure.available.amount) > 0;
}
