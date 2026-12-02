/**
 * Quotation and order arithmetic, ported line for line from the backend (app/services/pricing.py,
 * ADR 0023) so editors show the totals the server will store, before saving. Exact decimals only.
 *
 * - A line's amount is quantity × unit price. Unit prices keep their 4 stored decimals.
 * - Every printed amount (line gross, line discount, header discount, freight, insurance) is rounded
 *   ONCE to the currency's minor unit, half up. Totals are exact sums of printed amounts.
 * - Freight and insurance follow the Incoterm (see `chargeRules`).
 * - Insurance from a rate: I = r·k·(G + F) / (1 − r·k), on cover k (110% by default).
 * - Margin = goods value − supplier cost, only when every line has a cost.
 */
import { Dec, dec, decOrNull, sum, type DecLike } from "./decimal";
import { minorUnits } from "./currency";
import { chargeRules, type IncotermCode } from "./incoterms";

export const DEFAULT_COVER_PCT = "110";
const MIN_COVER = dec(100);
const MAX_COVER = dec(200);
const HUNDRED = Dec.HUNDRED;
const MAX_AMOUNT = dec("99999999999999.9999");

export type PricingErrorCode =
  | "unknown_currency"
  | "currency_mismatch"
  | "no_lines"
  | "quantity_not_positive"
  | "negative_amount"
  | "percent_out_of_range"
  | "too_precise"
  | "discount_both"
  | "discount_exceeds_subtotal"
  | "freight_not_allowed"
  | "insurance_not_allowed"
  | "freight_required"
  | "insurance_both"
  | "insurance_rate_too_high"
  | "cover_out_of_range"
  | "amount_too_large"
  | "not_a_number"
  | "incomplete";

/** The backend's copy for each pricing error (app/core/copy.py PRICING). */
const COPY: Record<PricingErrorCode, (p: Record<string, string>) => string> = {
  unknown_currency: (p) => `${p.currency} isn't a currency we can price in. Use an ISO 4217 code like USD.`,
  currency_mismatch: (p) => `Every line must be in ${p.expected}; one is in ${p.currency}. Convert it first.`,
  no_lines: () => "Add at least one line.",
  quantity_not_positive: () => "Quantities must be more than zero.",
  negative_amount: () => "Prices, costs and charges can't be negative.",
  percent_out_of_range: () => "Percentages must be between 0 and 100.",
  too_precise: (p) => `${p.currency} amounts can't have that many decimal places.`,
  discount_both: () => "Give the discount as a percentage or an amount, not both.",
  discount_exceeds_subtotal: () => "The discount is larger than the lines it applies to.",
  freight_not_allowed: (p) => `${p.incoterm} prices don't include freight. Remove it or change the Incoterm.`,
  insurance_not_allowed: (p) => `${p.incoterm} prices don't include insurance. Remove it or change the Incoterm.`,
  freight_required: (p) => `${p.incoterm} prices must include freight. Enter the freight amount.`,
  insurance_both: () => "Give the insurance as an amount or as a rate, not both.",
  insurance_rate_too_high: () => "That insurance rate is too high to price.",
  cover_out_of_range: () => "Insurance cover must be between 100% and 200% of the CIF value.",
  amount_too_large: () => "That amount is too large.",
  not_a_number: () => "Enter a real number.",
  incomplete: (p) => `Still missing: ${p.missing}.`,
};

export class PricingError extends Error {
  readonly code: PricingErrorCode;
  readonly params: Record<string, string>;
  constructor(code: PricingErrorCode, params: Record<string, string> = {}) {
    super(COPY[code](params));
    this.name = "PricingError";
    this.code = code;
    this.params = params;
  }
}

/** Valid so far, but a price, the freight or the insurance is still missing (a draft). */
export class IncompletePricingError extends PricingError {
  readonly missing: string[];
  constructor(missing: string[]) {
    super("incomplete", { missing: missing.join(", ") });
    this.name = "IncompletePricingError";
    this.missing = missing;
  }
}

export interface LineInput {
  quantity: DecLike;
  unit_price?: DecLike | null;
  discount_pct?: DecLike | null;
  unit_cost?: DecLike | null;
  /** When given, must equal the quotation currency. */
  currency?: string | null;
  cost_currency?: string | null;
}

export interface QuoteInput {
  currency: string;
  incoterm: IncotermCode | null;
  lines: readonly LineInput[];
  freight?: DecLike | null;
  insurance?: DecLike | null;
  /** Premium as a percentage of the insured value ("0.15" = 0.15%). */
  insurance_rate_pct?: DecLike | null;
  insurance_cover_pct?: DecLike | null;
  discount_pct?: DecLike | null;
  discount_amount?: DecLike | null;
}

export interface LineResult {
  gross: Dec;
  discount: Dec;
  net: Dec;
  cost: Dec | null;
}

export interface QuoteResult {
  currency: string;
  minor_units: number;
  lines: LineResult[];
  subtotal: Dec;
  discount: Dec;
  goods_value: Dec;
  freight: Dec;
  insurance: Dec;
  insured_value: Dec | null;
  total: Dec;
  exact_total: Dec;
  cost_total: Dec | null;
  margin: Dec | null;
  margin_pct: Dec | null;
  rounding_difference: Dec;
}

export function digitsOf(currency: string): number {
  const d = minorUnits(currency);
  if (d === null) throw new PricingError("unknown_currency", { currency });
  return d;
}

/** Round to the currency's minor unit, half up. */
export function roundMoney(amount: DecLike, currency: string): Dec {
  return dec(amount).round(digitsOf(currency));
}

/** Money text at the currency's minor unit ("1250.50", "125000" for JPY, "12.345" for KWD). */
export function moneyText(amount: DecLike, currency: string): string {
  return dec(amount).toFixed(digitsOf(currency));
}

/** Advance due on a proforma: `pct`% of `total`, rounded once. */
export function advanceAmount(total: DecLike, pct: DecLike, currency: string): Dec {
  const p = dec(pct);
  percent(p);
  return roundMoney(dec(total).mul(p).div(HUNDRED), currency);
}

function num(value: DecLike | null | undefined): Dec | null {
  try {
    return decOrNull(value);
  } catch {
    throw new PricingError("not_a_number");
  }
}

function percent(value: Dec, allowZero = true) {
  if (value.isNegative() || value.gt(HUNDRED) || (!allowZero && value.isZero())) throw new PricingError("percent_out_of_range");
}

function nonNegative(value: Dec | null) {
  if (value && value.isNegative()) throw new PricingError("negative_amount");
}

function fitsMinorUnit(value: Dec | null, digits: number, currency: string) {
  if (value && value.hasMoreDigitsThan(digits)) throw new PricingError("too_precise", { currency });
}

function checkSize(...values: (Dec | null)[]) {
  for (const v of values) if (v && v.abs().gt(MAX_AMOUNT)) throw new PricingError("amount_too_large");
}

interface Parsed {
  lines: { quantity: Dec; unit_price: Dec | null; discount_pct: Dec; unit_cost: Dec | null; currency?: string | null; cost_currency?: string | null }[];
  freight: Dec | null;
  insurance: Dec | null;
  rate: Dec | null;
  cover: Dec;
  discount_pct: Dec | null;
  discount_amount: Dec | null;
}

function parse(q: QuoteInput): Parsed {
  return {
    lines: q.lines.map((ln) => ({
      quantity: num(ln.quantity) ?? Dec.ZERO,
      unit_price: num(ln.unit_price),
      discount_pct: num(ln.discount_pct) ?? Dec.ZERO,
      unit_cost: num(ln.unit_cost),
      currency: ln.currency,
      cost_currency: ln.cost_currency,
    })),
    freight: num(q.freight),
    insurance: num(q.insurance),
    rate: num(q.insurance_rate_pct),
    cover: num(q.insurance_cover_pct) ?? dec(DEFAULT_COVER_PCT),
    discount_pct: num(q.discount_pct),
    discount_amount: num(q.discount_amount),
  };
}

/** Raise on inconsistent inputs; return what's missing (empty when priceable). */
function validate(q: QuoteInput, p: Parsed, digits: number): string[] {
  if (!p.lines.length) throw new PricingError("no_lines");
  const missing: string[] = [];
  p.lines.forEach((ln, i) => {
    if (ln.currency && ln.currency !== q.currency) throw new PricingError("currency_mismatch", { currency: ln.currency, expected: q.currency });
    if (ln.cost_currency && ln.cost_currency !== q.currency) throw new PricingError("currency_mismatch", { currency: ln.cost_currency, expected: q.currency });
    if (!ln.quantity.isPositive()) throw new PricingError("quantity_not_positive");
    nonNegative(ln.unit_price);
    nonNegative(ln.unit_cost);
    percent(ln.discount_pct);
    if (ln.unit_price === null) missing.push(`price:${i + 1}`);
  });
  if (p.discount_pct && p.discount_amount) throw new PricingError("discount_both");
  if (p.discount_pct) percent(p.discount_pct);
  nonNegative(p.discount_amount);
  fitsMinorUnit(p.discount_amount, digits, q.currency);

  const rules = chargeRules(q.incoterm);
  nonNegative(p.freight);
  nonNegative(p.insurance);
  fitsMinorUnit(p.freight, digits, q.currency);
  fitsMinorUnit(p.insurance, digits, q.currency);
  const hasFreight = !!p.freight && p.freight.isPositive();
  const hasInsurance = (!!p.insurance && p.insurance.isPositive()) || p.rate !== null;
  const name = q.incoterm ?? "-";
  if (rules.freight === "forbidden" && hasFreight) throw new PricingError("freight_not_allowed", { incoterm: name });
  if (rules.insurance === "forbidden" && hasInsurance) throw new PricingError("insurance_not_allowed", { incoterm: name });
  if (p.insurance && p.rate) throw new PricingError("insurance_both");
  if (p.rate) {
    percent(p.rate, false);
    if (p.cover.lt(MIN_COVER) || p.cover.gt(MAX_COVER)) throw new PricingError("cover_out_of_range");
    if (p.rate.mul(p.cover).gte(HUNDRED.mul(HUNDRED))) throw new PricingError("insurance_rate_too_high");
  }
  if (rules.freight === "required" && !hasFreight) {
    if (p.freight !== null) throw new PricingError("freight_required", { incoterm: name });
    missing.push("freight");
  }
  if (rules.insurance === "required" && !hasInsurance) missing.push("insurance");
  return missing;
}

/** Amounts for one line on its own (for drafts still missing other values). Null without a price. */
export function priceLine(line: LineInput, currency: string): LineResult | null {
  const digits = digitsOf(currency);
  const qty = num(line.quantity) ?? Dec.ZERO;
  const price = num(line.unit_price);
  const disc = num(line.discount_pct) ?? Dec.ZERO;
  const cost = num(line.unit_cost);
  if (price === null) return null;
  if (!qty.isPositive()) throw new PricingError("quantity_not_positive");
  nonNegative(price);
  nonNegative(cost);
  percent(disc);
  const exactGross = qty.mul(price);
  checkSize(exactGross);
  const gross = exactGross.round(digits);
  const discount = exactGross.mul(disc).div(HUNDRED).round(digits);
  return { gross, discount, net: gross.sub(discount), cost: cost ? qty.mul(cost).round(digits) : null };
}

/** Price a quotation or order. Throws `PricingError` / `IncompletePricingError`. */
export function price(q: QuoteInput): QuoteResult {
  const digits = digitsOf(q.currency);
  const p = parse(q);
  const missing = validate(q, p, digits);
  if (missing.length) throw new IncompletePricingError(missing);
  const rnd = (v: Dec) => v.round(digits);

  const lines: LineResult[] = [];
  let exactSubtotal = Dec.ZERO;
  const costs: Dec[] = [];
  for (const ln of p.lines) {
    const exactGross = ln.quantity.mul(ln.unit_price as Dec);
    const exactDiscount = exactGross.mul(ln.discount_pct).div(HUNDRED);
    const gross = rnd(exactGross);
    const discount = rnd(exactDiscount);
    const cost = ln.unit_cost ? rnd(ln.quantity.mul(ln.unit_cost)) : null;
    if (cost) costs.push(cost);
    checkSize(exactGross, cost);
    lines.push({ gross, discount, net: gross.sub(discount), cost });
    exactSubtotal = exactSubtotal.add(exactGross.sub(exactDiscount));
  }

  const subtotal = sum(lines.map((l) => l.net));
  let discount: Dec;
  let exactDiscountTotal: Dec;
  if (p.discount_pct) {
    discount = rnd(subtotal.mul(p.discount_pct).div(HUNDRED));
    exactDiscountTotal = exactSubtotal.mul(p.discount_pct).div(HUNDRED);
  } else {
    discount = rnd(p.discount_amount ?? Dec.ZERO);
    exactDiscountTotal = discount;
  }
  if (discount.gt(subtotal)) throw new PricingError("discount_exceeds_subtotal");
  const goods = subtotal.sub(discount);
  const exactGoods = exactSubtotal.sub(exactDiscountTotal);

  const freight = rnd(p.freight ?? Dec.ZERO);
  let insurance: Dec;
  let exactInsurance: Dec;
  let insuredValue: Dec | null = null;
  if (p.rate) {
    const rk = p.rate.div(HUNDRED).mul(p.cover.div(HUNDRED));
    const oneMinus = Dec.ONE.sub(rk);
    insurance = rnd(rk.mul(goods.add(freight)).div(oneMinus));
    exactInsurance = rk.mul(exactGoods.add(freight)).div(oneMinus);
    insuredValue = rnd(goods.add(freight).add(insurance).mul(p.cover).div(HUNDRED));
  } else {
    insurance = rnd(p.insurance ?? Dec.ZERO);
    exactInsurance = insurance;
  }

  const total = goods.add(freight).add(insurance);
  const exactTotal = exactGoods.add(freight).add(exactInsurance);
  checkSize(subtotal, goods, insurance, total, insuredValue);

  let costTotal: Dec | null = null;
  let margin: Dec | null = null;
  let marginPct: Dec | null = null;
  if (costs.length === p.lines.length) {
    costTotal = sum(costs);
    margin = goods.sub(costTotal);
    if (goods.isPositive()) marginPct = margin.mul(HUNDRED).div(goods).round(2);
  }
  return {
    currency: q.currency,
    minor_units: digits,
    lines,
    subtotal,
    discount,
    goods_value: goods,
    freight,
    insurance,
    insured_value: insuredValue,
    total,
    exact_total: exactTotal,
    cost_total: costTotal,
    margin,
    margin_pct: marginPct,
    rounding_difference: total.sub(exactTotal),
  };
}

/** Human text for `pricing_missing` codes ("the price on line 2, freight"). */
export function missingText(missing: readonly string[]): string {
  return missing
    .map((m) => (m.startsWith("price:") ? `the price on line ${m.slice(6)}` : m === "freight" ? "freight" : m === "insurance" ? "insurance" : m))
    .join(", ");
}

/** The stored amounts a priced header carries (strings, as the API returns them). */
export interface PricedAmounts {
  pricing_status: "complete" | "incomplete";
  pricing_missing: string[];
  subtotal_amount: string | null;
  discount_total: string | null;
  goods_amount: string | null;
  insurance_total: string | null;
  total_amount: string | null;
  cost_total: string | null;
  margin_amount: string | null;
  margin_pct: string | null;
  lines: { line_amount: string | null; line_discount: string | null; line_total: string | null }[];
}

/**
 * The backend's `_reprice`: every stored amount from the inputs. An incomplete draft gets per-line
 * amounts where it can and empty totals plus what's missing; inconsistent input throws.
 */
export function reprice(q: QuoteInput): PricedAmounts {
  const digits = digitsOf(q.currency);
  const text = (d: Dec | null) => (d === null ? null : d.toFixed(digits));
  try {
    const r = price(q);
    return {
      pricing_status: "complete",
      pricing_missing: [],
      subtotal_amount: text(r.subtotal),
      discount_total: text(r.discount),
      goods_amount: text(r.goods_value),
      insurance_total: text(r.insurance),
      total_amount: text(r.total),
      cost_total: text(r.cost_total),
      margin_amount: text(r.margin),
      margin_pct: r.margin_pct ? r.margin_pct.toFixed(2) : null,
      lines: r.lines.map((l) => ({ line_amount: text(l.gross), line_discount: text(l.discount), line_total: text(l.net) })),
    };
  } catch (err) {
    if (!(err instanceof IncompletePricingError)) throw err;
    return {
      pricing_status: "incomplete",
      pricing_missing: err.missing,
      subtotal_amount: null,
      discount_total: null,
      goods_amount: null,
      insurance_total: null,
      total_amount: null,
      cost_total: null,
      margin_amount: null,
      margin_pct: null,
      lines: q.lines.map((ln) => {
        const one = priceLine(ln, q.currency);
        return { line_amount: text(one?.gross ?? null), line_discount: text(one?.discount ?? null), line_total: text(one?.net ?? null) };
      }),
    };
  }
}
