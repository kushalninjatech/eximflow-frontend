/**
 * Freight quotes to landed cost and the recommendation between them (SHP-19), ported from the backend
 * (`app/services/freight/landed_cost.py`, ADR 0057). Exact decimals; no exchange rate is ever assumed.
 *
 * Landed = ocean freight + surcharges + origin + destination charges. Per-container charges × container count;
 * per-BL and per-shipment once. Each line rounds once to its currency's minor unit; totals are exact sums.
 * Free days at destination have a value: `adjusted = landed − (free days − baseline) × per diem × containers`.
 * Recommendation: lowest adjusted cost; ties to the faster, then the cheaper, then the older quote.
 */
import type { ChargeBasis, ChargeCode, ChargeSide, ComparedQuote, FreightCharge, FreightComparison, FreightLine, FreightQuote, MoneyOut } from "../types";
import * as dec from "./decimal";

export type QuoteExclusion = NonNullable<ComparedQuote["excluded"]>;
export type RecommendationTag = ComparedQuote["tags"][number];

export const CHARGE_SIDE_OF: Record<ChargeCode, ChargeSide> = {
  OCEAN: "freight",
  BAF: "freight",
  CAF: "freight",
  PSS: "freight",
  GRI: "freight",
  LSS: "freight",
  EBS: "freight",
  WRS: "freight",
  ETS: "freight",
  THC: "origin",
  DOC: "origin",
  SEAL: "origin",
  ISPS: "origin",
  DO: "destination",
  CUSTOMS: "origin",
  OTHER: "origin",
};

export interface PricedLine {
  code: ChargeCode;
  side: ChargeSide;
  basis: ChargeBasis;
  currency: string;
  unit_amount: string;
  quantity: number;
  amount: string;
  description: string | null;
}

export interface LandedCost {
  lines: PricedLine[];
  by_side: Record<ChargeSide, MoneyOut[]>;
  totals: MoneyOut[];
  /** One currency: its total. Several or none: null (no single landed cost). */
  landed: MoneyOut | null;
  issues: QuoteExclusion[];
}

export function chargeQuantity(basis: ChargeBasis, containerCount: number): number {
  if (containerCount < 1) throw new Error("container_count must be at least 1");
  return basis === "per_container" ? containerCount : 1;
}

export function priceCharge(c: Pick<FreightCharge, "code" | "side" | "currency" | "unit_amount" | "description"> & { basis?: ChargeBasis | null }, containerCount: number): PricedLine {
  const unit = String(c.unit_amount);
  if (dec.isNegative(unit)) throw new Error("charges can't be negative");
  const basis = c.basis ?? "per_container";
  const quantity = chargeQuantity(basis, containerCount);
  return { code: c.code, side: c.side, basis, currency: c.currency, unit_amount: unit, quantity, amount: dec.roundMoney(dec.mul(unit, quantity), c.currency), description: c.description ?? null };
}

function totals(lines: readonly { amount: string; currency: string }[]): MoneyOut[] {
  return dec.totalsByCurrency(lines, (l) => l);
}

export function landedCost(charges: readonly (Pick<FreightCharge, "code" | "side" | "currency" | "unit_amount" | "description"> & { basis?: ChargeBasis | null })[], containerCount: number): LandedCost {
  const lines = charges.map((c) => priceCharge(c, containerCount));
  const sides: ChargeSide[] = ["freight", "origin", "destination"];
  const by_side = Object.fromEntries(sides.map((s) => [s, totals(lines.filter((l) => l.side === s))])) as Record<ChargeSide, MoneyOut[]>;
  const t = totals(lines);
  const issues: QuoteExclusion[] = [];
  if (!charges.some((c) => c.code === "OCEAN")) issues.push("no_ocean_freight");
  if (t.length > 1) issues.push("mixed_currency");
  if (t.length === 0) issues.push("no_total");
  return { lines, by_side, totals: t, landed: t.length === 1 ? t[0] : null, issues };
}

/** The API's quote lines for priced charges (`FreightLineRead`). */
export function toFreightLines(priced: readonly PricedLine[]): FreightLine[] {
  return priced.map((p, i) => ({ line_no: i + 1, charge_code: p.code, side: p.side, basis: p.basis, currency: p.currency, unit_amount: p.unit_amount, quantity: p.quantity, amount: p.amount, description: p.description, evidence: null }));
}

/** Charges back from a quote's lines (to edit a received quote by hand: the AI's manual twin). */
export function chargesOf(q: Pick<FreightQuote, "lines">): FreightCharge[] {
  return q.lines.map((l) => ({ code: l.charge_code, side: l.side, basis: l.basis, currency: l.currency, unit_amount: l.unit_amount, description: l.description }));
}

export interface CompareOptions {
  /** YYYY-MM-DD; quotes valid until before it are expired. */
  today: string;
  assumedPerDiem?: MoneyOut | null;
}

function exclusion(q: FreightQuote, cost: LandedCost, today: string): QuoteExclusion | null {
  if (q.valid_until && q.valid_until < today) return "expired";
  if (q.needs_review) return "needs_review";
  for (const issue of ["no_ocean_freight", "mixed_currency", "no_total"] as const) if (cost.issues.includes(issue)) return issue;
  return null;
}

const EXCLUSION_TEXT: Record<QuoteExclusion, string> = {
  expired: "The quote has expired.",
  no_total: "The quote has no charges yet.",
  mixed_currency: "The charges are in more than one currency, so there's no single landed cost.",
  other_currency: "The quote is in a different currency from the others.",
  no_ocean_freight: "The quote has no ocean freight.",
  needs_review: "Read by AI and not checked yet.",
};

/** Compare quotes on one lane (backend `compare_quotes` + the service's reasons). */
export function compareQuotes(quotes: readonly FreightQuote[], opts: CompareOptions): FreightComparison {
  const costs = new Map(quotes.map((q) => [q.id, landedCost(chargesOf(q), q.container_count)]));
  const excluded = new Map<string, QuoteExclusion | null>(quotes.map((q) => [q.id, exclusion(q, costs.get(q.id)!, opts.today)]));
  let eligible = quotes.filter((q) => !excluded.get(q.id));

  const counts = new Map<string, number>();
  for (const q of eligible) {
    const c = costs.get(q.id)!.landed!.currency;
    counts.set(c, (counts.get(c) ?? 0) + 1);
  }
  const target = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
  for (const q of eligible) if (costs.get(q.id)!.landed!.currency !== target) excluded.set(q.id, "other_currency");
  eligible = eligible.filter((q) => !excluded.get(q.id));

  const baseline = eligible.length ? Math.min(...eligible.map((q) => q.free_days_destination ?? 0)) : null;
  const values = new Map<string, string | null>();
  const adjusted = new Map<string, string>();
  for (const q of eligible) {
    const total = costs.get(q.id)!.landed!.amount;
    let rate: string | null = null;
    if (q.per_diem && q.per_diem.currency === target) rate = q.per_diem.amount;
    else if (opts.assumedPerDiem && opts.assumedPerDiem.currency === target) rate = opts.assumedPerDiem.amount;
    const extra = (q.free_days_destination ?? 0) - (baseline ?? 0);
    const value = rate !== null ? dec.mul(dec.mul(rate, extra), q.container_count) : null;
    values.set(q.id, value);
    adjusted.set(q.id, dec.sub(total, value ?? "0"));
  }

  const tags = new Map<string, RecommendationTag[]>(quotes.map((q) => [q.id, []]));
  const order = new Map(quotes.map((q, i) => [q.id, i]));
  const landedOf = (q: FreightQuote) => costs.get(q.id)!.landed!.amount;
  const by = <T>(xs: T[], cmp: (a: T, b: T) => number) => [...xs].sort(cmp)[0];
  let recommended: FreightQuote | null = null;
  if (eligible.length) {
    tags.get(by(eligible, (a, b) => dec.cmp(landedOf(a), landedOf(b)) || order.get(a.id)! - order.get(b.id)!).id)!.push("cheapest");
    const timed = eligible.filter((q) => q.transit_days !== null);
    if (timed.length) tags.get(by(timed, (a, b) => a.transit_days! - b.transit_days! || dec.cmp(landedOf(a), landedOf(b)) || order.get(a.id)! - order.get(b.id)!).id)!.push("fastest");
    const withFree = eligible.filter((q) => q.free_days_destination !== null);
    if (withFree.length) tags.get(by(withFree, (a, b) => b.free_days_destination! - a.free_days_destination! || dec.cmp(landedOf(a), landedOf(b)) || order.get(a.id)! - order.get(b.id)!).id)!.push("most_free_days");
    recommended = by(eligible, (a, b) => dec.cmp(adjusted.get(a.id)!, adjusted.get(b.id)!) || (a.transit_days ?? 10_000) - (b.transit_days ?? 10_000) || dec.cmp(landedOf(a), landedOf(b)) || order.get(a.id)! - order.get(b.id)!);
    tags.get(recommended.id)!.push("best_value");
  }

  const compared: ComparedQuote[] = quotes.map((q) => {
    const ex = excluded.get(q.id) ?? null;
    const t = tags.get(q.id)!;
    const reasons = ex ? [] : reasonsFor(q, t, values.get(q.id) ?? null, target, baseline);
    return {
      quote: q,
      landed: costs.get(q.id)!.landed,
      adjusted: adjusted.has(q.id) && target ? { amount: dec.roundMoney(adjusted.get(q.id)!, target), currency: target } : null,
      free_days_value: values.get(q.id) && target ? { amount: dec.roundMoney(values.get(q.id)!, target), currency: target } : null,
      excluded: ex,
      excluded_reason: ex ? EXCLUSION_TEXT[ex] : null,
      tags: t,
      reasons,
    };
  });

  const first = quotes[0];
  return {
    origin: first?.origin ?? "",
    destination: first?.destination ?? "",
    equipment: first?.equipment ?? "",
    currency: target,
    baseline_free_days: baseline,
    quotes: compared,
    recommended_quote_id: recommended?.id ?? null,
    recommendation: recommended ? compared.find((c) => c.quote.id === recommended!.id)!.reasons : [],
  };
}

function reasonsFor(q: FreightQuote, tags: RecommendationTag[], value: string | null, currency: string | null, baseline: number | null): string[] {
  const out: string[] = [];
  if (tags.includes("best_value")) out.push("Lowest cost once free days are counted.");
  if (tags.includes("cheapest")) out.push("Lowest landed cost.");
  if (tags.includes("fastest") && q.transit_days !== null) out.push(`Fastest: ${q.transit_days} days in transit.`);
  if (tags.includes("most_free_days") && q.free_days_destination !== null) out.push(`Most free days at destination (${q.free_days_destination}).`);
  if (value && currency && baseline !== null && dec.gt(value, "0")) out.push(`${(q.free_days_destination ?? 0) - baseline} more free days than the fewest offered, worth ${dec.roundMoney(value, currency)} ${currency}.`);
  return out;
}

/** Days until a quote expires (negative: expired), or null without a validity date. */
export function quoteDaysLeft(q: Pick<FreightQuote, "valid_until">, today: string): number | null {
  if (!q.valid_until) return null;
  return Math.round((Date.parse(`${q.valid_until}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Which actions a quote allows in its status (the backend's quote machine). */
export function quoteActions(q: Pick<FreightQuote, "status" | "needs_review" | "booking_approval_id" | "request_approval_id">): { confirm: boolean; select: boolean; requestBooking: boolean; edit: boolean } {
  return {
    confirm: q.status === "received" && q.needs_review,
    select: q.status === "received" && !q.needs_review && !q.request_approval_id,
    requestBooking: q.status === "selected" && !q.booking_approval_id,
    edit: q.status === "requested" || q.status === "received",
  };
}
