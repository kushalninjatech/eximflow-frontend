/**
 * Cost sheets (QUO-03): the Incoterms 2020 price ladder and the reverse calculation, ported from
 * the backend (app/services/costing.py, ADRs 0023/0086). Pure, exact decimals. The mock serves
 * `POST /costing/calculate` and the cost-sheet endpoints with it, and the cost-sheet tab can show
 * a live ladder while the person types.
 *
 * For every term and line: P = C / (1 − m − p), where C is the line's fixed cost at that term, m the
 * margin as a share of the price and p the percentage elements the term covers. The reverse
 * calculation solves m from a target unit price at one term and prices the other terms with it.
 */
import type { Schema } from "@/lib/api/core/typed";
import { Dec, dec, decOrNull, sum, type DecLike } from "./decimal";
import { minorUnits } from "./currency";
import { LADDER, type IncotermCode } from "./incoterms";

export type CostStage = Schema<"CostStage">;
export type CostElementCode = Schema<"CostElementCode">;
export type CostBasis = Schema<"CostBasis">;
export type CostingResultRead = Schema<"CostingResultRead">;
export type LadderTermRead = Schema<"LadderTermRead">;

export const ELEMENT_STAGE: Readonly<Record<CostElementCode, CostStage>> = {
  packing: "origin",
  inland_origin: "export",
  export_clearance: "export",
  origin_terminal: "loading",
  main_freight: "carriage",
  insurance: "insurance",
  destination_terminal: "destination",
  inland_destination: "destination",
  unloading: "unloading",
  import_clearance: "import",
  duties_taxes: "import",
  finance: "price",
  commission: "price",
  bank_charges: "price",
  other: "origin",
};

const E: CostStage[] = ["origin", "price"];
const F: CostStage[] = [...E, "export"];
const FOB_S: CostStage[] = [...F, "loading"];
const C: CostStage[] = [...FOB_S, "carriage"];
const CI: CostStage[] = [...C, "insurance"];
const D: CostStage[] = [...CI, "destination"];

/** Which cost stages each term's price covers (seller's costs, Incoterms A9). */
export const TERM_STAGES: Readonly<Record<IncotermCode, ReadonlySet<CostStage>>> = {
  EXW: new Set(E),
  FCA: new Set(F),
  FAS: new Set(F),
  FOB: new Set(FOB_S),
  CFR: new Set(C),
  CIF: new Set(CI),
  CPT: new Set(C),
  CIP: new Set(CI),
  DAP: new Set(D),
  DPU: new Set([...D, "unloading"]),
  DDP: new Set([...D, "import"]),
};

export const COST_ELEMENT_LABELS: Readonly<Record<string, string>> = {
  goods: "Goods",
  packing: "Packing and marking",
  inland_origin: "Inland freight to port",
  export_clearance: "Export clearance",
  origin_terminal: "Origin terminal and loading",
  main_freight: "Main freight",
  insurance: "Cargo insurance",
  destination_terminal: "Destination terminal",
  inland_destination: "Delivery to the named place",
  unloading: "Unloading at destination",
  import_clearance: "Import clearance",
  duties_taxes: "Import duties and taxes",
  finance: "Finance cost",
  commission: "Commission",
  bank_charges: "Bank charges",
  other: "Other cost",
};

const ELEMENT_ORDER: CostElementCode[] = [
  "packing", "inland_origin", "export_clearance", "origin_terminal", "main_freight", "insurance", "destination_terminal",
  "inland_destination", "unloading", "import_clearance", "duties_taxes", "finance", "commission", "bank_charges", "other",
];

const PERCENT_CODES = new Set<CostElementCode>(["insurance", "finance", "commission", "bank_charges", "duties_taxes", "other"]);
const GOODS = "goods";
const HUNDRED = Dec.HUNDRED;
const MAX_AMOUNT = dec("99999999999999.9999");

export type CostingErrorCode =
  | "no_lines" | "too_many" | "unknown_currency" | "quantity_not_positive" | "negative_amount" | "target_not_positive"
  | "margin_out_of_range" | "margin_required" | "target_incoterm_required" | "duplicate_element" | "element_line_unknown"
  | "stage_only_other" | "percent_not_allowed" | "percent_needs_rate" | "percent_out_of_range" | "amount_needs_amount"
  | "amount_too_large" | "per_unit_mixed_units" | "cover_only_insurance" | "cover_out_of_range" | "duplicate_incentive"
  | "fx_rate_not_positive" | "fx_rate_missing" | "percentages_too_high" | "not_a_number";

const COPY: Record<CostingErrorCode, (p: Record<string, string>) => string> = {
  no_lines: () => "Add at least one line to cost.",
  too_many: () => "A cost sheet can have up to 200 lines, 100 cost elements and 20 incentives.",
  unknown_currency: (p) => `${p.currency} isn't a currency we can cost in. Use an ISO 4217 code like USD.`,
  quantity_not_positive: () => "Quantities must be more than zero.",
  negative_amount: () => "Costs can't be negative.",
  target_not_positive: () => "A target price must be more than zero.",
  margin_out_of_range: () => "The margin must be more than -100% and less than 100%.",
  margin_required: () => "Give a target margin, or a target price on every line.",
  target_incoterm_required: () => "Say which Incoterm the target prices are for.",
  duplicate_element: (p) => `${p.code} appears twice. Combine the amounts into one element.`,
  element_line_unknown: (p) => `There is no line ${p.line} on this cost sheet.`,
  stage_only_other: () => "Only an 'other' cost can say where it arises.",
  percent_not_allowed: (p) => `${p.code} can't be a percentage. Enter an amount.`,
  percent_needs_rate: (p) => `Give ${p.code} as a percentage (rate) only.`,
  percent_out_of_range: () => "Percentages must be at least 0 and less than 100.",
  amount_needs_amount: (p) => `Give ${p.code} as an amount only.`,
  amount_too_large: () => "That amount is too large.",
  per_unit_mixed_units: (p) => `The lines use different units, so ${p.code} per unit must name its line.`,
  cover_only_insurance: () => "Only a percentage insurance element has a cover.",
  cover_out_of_range: () => "Insurance cover must be between 100% and 200% of the price.",
  duplicate_incentive: (p) => `${p.code} appears twice.`,
  fx_rate_not_positive: (p) => `The ${p.base}/${p.quote} rate must be more than zero.`,
  fx_rate_missing: (p) => `Add an exchange rate from ${p.currency} to ${p.to}, or record one under FX rates.`,
  percentages_too_high: (p) => `The margin and percentages leave nothing to cover the costs at ${p.incoterm}.`,
  not_a_number: () => "Enter a real number.",
};

export class CostingError extends Error {
  readonly code: CostingErrorCode;
  constructor(code: CostingErrorCode, params: Record<string, string> = {}) {
    super(COPY[code](params));
    this.name = "CostingError";
    this.code = code;
  }
}

export interface CostLineInput {
  quantity: DecLike;
  unit: string;
  unit_cost?: DecLike | null;
  packing_cost?: DecLike | null;
  cost_currency?: string | null;
  target_unit_price?: DecLike | null;
  ref?: string | null;
}

export interface CostElementInput {
  code: CostElementCode;
  basis: CostBasis;
  amount?: DecLike | null;
  currency?: string | null;
  rate_pct?: DecLike | null;
  cover_pct?: DecLike | null;
  stage?: CostStage | null;
  /** 1-based: the element belongs to one line only. */
  line?: number | null;
  label?: string | null;
}

export interface FxRateInput {
  base: string;
  quote: string;
  rate: DecLike;
  rate_date?: string | null;
  source?: "given" | "fx_table";
}

export interface IncentiveInput {
  code: string;
  name: string;
  rate_pct: DecLike;
}

export interface CostingInput {
  currency: string;
  lines: readonly CostLineInput[];
  elements?: readonly CostElementInput[];
  margin_pct?: DecLike | null;
  target_incoterm?: IncotermCode | null;
  incoterm?: IncotermCode | null;
  fx_rates?: readonly FxRateInput[];
  incentives?: readonly IncentiveInput[];
}

/** Exact per-line values at one term, for applying a sheet to a quotation. */
export interface ExactLine {
  exact_price: Dec;
  exact_cost: Dec;
  by_stage: Map<CostStage, Dec>;
}

export interface CostingOutcome {
  read: CostingResultRead;
  /** term → exact values per line, in line order. */
  exact: Map<IncotermCode, ExactLine[]>;
}

function n(v: DecLike | null | undefined): Dec | null {
  try {
    return decOrNull(v);
  } catch {
    throw new CostingError("not_a_number");
  }
}

function digits(currency: string): number {
  const d = minorUnits(currency);
  if (d === null) throw new CostingError("unknown_currency", { currency });
  return d;
}

interface WorkLine {
  quantity: Dec;
  unit: string;
  ref: string | null;
  fixed: Map<string, [CostStage, Dec]>;
  percent: [string, CostStage, Dec][];
  target: Dec | null;
  margin: Dec;
  fromTarget: boolean;
}

function validate(data: CostingInput) {
  const elements = data.elements ?? [];
  const incentives = data.incentives ?? [];
  if (!data.lines.length) throw new CostingError("no_lines");
  if (data.lines.length > 200 || elements.length > 100 || incentives.length > 20) throw new CostingError("too_many");
  digits(data.currency);
  for (const ln of data.lines) {
    if (!(n(ln.quantity) ?? Dec.ZERO).isPositive()) throw new CostingError("quantity_not_positive");
    if ((n(ln.unit_cost) ?? Dec.ZERO).isNegative() || (n(ln.packing_cost) ?? Dec.ZERO).isNegative()) throw new CostingError("negative_amount");
    const t = n(ln.target_unit_price);
    if (t && !t.isPositive()) throw new CostingError("target_not_positive");
    if (ln.cost_currency) digits(ln.cost_currency);
  }
  const margin = n(data.margin_pct);
  if (margin && (margin.lte(HUNDRED.neg()) || margin.gte(HUNDRED))) throw new CostingError("margin_out_of_range");
  if (data.lines.some((l) => n(l.target_unit_price) === null) && margin === null) throw new CostingError("margin_required");
  if (data.lines.some((l) => n(l.target_unit_price) !== null) && !(data.target_incoterm ?? data.incoterm)) throw new CostingError("target_incoterm_required");
  const units = new Set(data.lines.map((l) => l.unit));
  const seen = new Set<string>();
  for (const el of elements) {
    const key = `${el.code}:${el.line ?? ""}`;
    if (el.code !== "other" && seen.has(key)) throw new CostingError("duplicate_element", { code: el.code });
    seen.add(key);
    if (el.line != null && (el.line < 1 || el.line > data.lines.length)) throw new CostingError("element_line_unknown", { line: String(el.line) });
    if (el.stage && el.code !== "other") throw new CostingError("stage_only_other");
    const rate = n(el.rate_pct);
    const amount = n(el.amount);
    if (el.basis === "percent") {
      if (!PERCENT_CODES.has(el.code)) throw new CostingError("percent_not_allowed", { code: el.code });
      if (rate === null || amount !== null) throw new CostingError("percent_needs_rate", { code: el.code });
      if (rate.isNegative() || rate.gte(HUNDRED)) throw new CostingError("percent_out_of_range");
    } else {
      if (amount === null || rate !== null) throw new CostingError("amount_needs_amount", { code: el.code });
      if (amount.isNegative()) throw new CostingError("negative_amount");
      if (amount.gt(MAX_AMOUNT)) throw new CostingError("amount_too_large");
      if (el.currency) digits(el.currency);
      if (el.basis === "per_unit" && el.line == null && units.size > 1) throw new CostingError("per_unit_mixed_units", { code: el.code });
    }
    const cover = n(el.cover_pct);
    if (cover) {
      if (el.code !== "insurance" || el.basis !== "percent") throw new CostingError("cover_only_insurance");
      if (cover.lt(100) || cover.gt(200)) throw new CostingError("cover_out_of_range");
    }
  }
  const codes = new Set<string>();
  for (const inc of incentives) {
    if (codes.has(inc.code)) throw new CostingError("duplicate_incentive", { code: inc.code });
    codes.add(inc.code);
    const r = dec(inc.rate_pct);
    if (r.isNegative() || r.gte(HUNDRED)) throw new CostingError("percent_out_of_range");
  }
}

class Fx {
  readonly used = new Map<string, FxRateInput>();
  constructor(private readonly currency: string, private readonly rates: readonly FxRateInput[]) {}
  factor(currency: string | null | undefined): Dec {
    if (!currency || currency === this.currency) return Dec.ONE;
    for (const r of this.rates) {
      const rate = dec(r.rate);
      if (!rate.isPositive()) throw new CostingError("fx_rate_not_positive", { base: r.base, quote: r.quote });
      if (r.base === currency && r.quote === this.currency) {
        this.used.set(`${r.base}/${r.quote}`, r);
        return rate;
      }
      if (r.base === this.currency && r.quote === currency) {
        this.used.set(`${r.base}/${r.quote}`, r);
        return Dec.ONE.div(rate);
      }
    }
    throw new CostingError("fx_rate_missing", { currency, to: this.currency });
  }
}

function buildLines(data: CostingInput, fx: Fx): WorkLine[] {
  const lines: WorkLine[] = data.lines.map((ln) => {
    const factor = fx.factor(ln.cost_currency);
    const qty = dec(ln.quantity);
    const fixed = new Map<string, [CostStage, Dec]>([[GOODS, ["origin", (n(ln.unit_cost) ?? Dec.ZERO).mul(qty).mul(factor)]]]);
    const packing = n(ln.packing_cost) ?? Dec.ZERO;
    if (!packing.isZero()) fixed.set("packing", ["origin", packing.mul(qty).mul(factor)]);
    return { quantity: qty, unit: ln.unit, ref: ln.ref ?? null, fixed, percent: [], target: n(ln.target_unit_price), margin: Dec.ZERO, fromTarget: false };
  });
  const bases = lines.map((l) => sum([...l.fixed.values()].map(([, a]) => a)));
  const totalBase = sum(bases);
  const add = (line: WorkLine, key: string, stage: CostStage, amount: Dec) => {
    const prev = line.fixed.get(key);
    line.fixed.set(key, [stage, (prev ? prev[1] : Dec.ZERO).add(amount)]);
  };
  for (const el of data.elements ?? []) {
    const stage: CostStage = el.code === "other" && el.stage ? el.stage : ELEMENT_STAGE[el.code];
    const key = el.code;
    const targets = el.line != null ? [lines[el.line - 1]] : lines;
    if (el.basis === "percent") {
      let share = dec(el.rate_pct as DecLike).div(HUNDRED);
      if (el.code === "insurance") share = share.mul((n(el.cover_pct) ?? dec(110)).div(HUNDRED));
      for (const line of targets) line.percent.push([key, stage, share]);
      continue;
    }
    const amount = dec(el.amount as DecLike).mul(fx.factor(el.currency));
    if (el.basis === "per_unit") for (const line of targets) add(line, key, stage, amount.mul(line.quantity));
    else if (el.line != null) add(lines[el.line - 1], key, stage, amount);
    else if (totalBase.isPositive()) lines.forEach((line, i) => add(line, key, stage, amount.mul(bases[i]).div(totalBase)));
    else for (const line of lines) add(line, key, stage, amount.div(lines.length));
  }
  return lines;
}

const fixedAt = (line: WorkLine, term: IncotermCode) => sum([...line.fixed.values()].filter(([s]) => TERM_STAGES[term].has(s)).map(([, a]) => a));
const shareAt = (line: WorkLine, term: IncotermCode) => sum(line.percent.filter(([, s]) => TERM_STAGES[term].has(s)).map(([, , sh]) => sh));
const pctOf = (part: Dec, whole: Dec): string | null => (whole.isZero() ? null : part.mul(HUNDRED).div(whole).round(2).toFixed(2));

/** Price every term of the ladder. Throws `CostingError` on input it can't cost. */
export function calculateCosting(data: CostingInput): CostingOutcome {
  validate(data);
  const d = digits(data.currency);
  const money = (v: Dec) => v.round(d);
  const fx = new Fx(data.currency, data.fx_rates ?? []);
  const lines = buildLines(data, fx);
  const targetTerm = data.target_incoterm ?? data.incoterm ?? null;
  const margin = n(data.margin_pct);
  for (const ln of lines) {
    if (ln.target) {
      const p = ln.target.mul(ln.quantity);
      ln.margin = Dec.ONE.sub(shareAt(ln, targetTerm as IncotermCode)).sub(fixedAt(ln, targetTerm as IncotermCode).div(p));
      ln.fromTarget = true;
    } else {
      ln.margin = (margin as Dec).div(HUNDRED);
    }
  }

  const exact = new Map<IncotermCode, ExactLine[]>();
  const ladder: LadderTermRead[] = LADDER.map((term) => {
    const stages = TERM_STAGES[term];
    const comps = new Map<string, [CostStage, Dec, boolean]>();
    const exactLines: ExactLine[] = [];
    const lineReads = lines.map((ln) => {
      const divisor = Dec.ONE.sub(ln.margin).sub(shareAt(ln, term));
      if (!divisor.isPositive()) throw new CostingError("percentages_too_high", { incoterm: term });
      const price = fixedAt(ln, term).div(divisor);
      if (price.gt(MAX_AMOUNT)) throw new CostingError("amount_too_large");
      const byStage = new Map<CostStage, Dec>();
      for (const [key, [stage, amount]] of ln.fixed) {
        if (!stages.has(stage)) continue;
        const prev = comps.get(key);
        comps.set(key, [stage, (prev ? prev[1] : Dec.ZERO).add(amount), false]);
        byStage.set(stage, (byStage.get(stage) ?? Dec.ZERO).add(amount));
      }
      for (const [key, stage, share] of ln.percent) {
        if (!stages.has(stage)) continue;
        const amount = share.mul(price);
        const prev = comps.get(key);
        comps.set(key, [stage, (prev ? prev[1] : Dec.ZERO).add(amount), true]);
        byStage.set(stage, (byStage.get(stage) ?? Dec.ZERO).add(amount));
      }
      const unitPrice = price.div(ln.quantity).round(4);
      const lineTotal = money(unitPrice.mul(ln.quantity));
      exactLines.push({ exact_price: price, exact_cost: price.mul(Dec.ONE.sub(ln.margin)), by_stage: byStage });
      return {
        ref: ln.ref,
        quantity: ln.quantity.toString(),
        unit: ln.unit,
        unit_price: unitPrice.toFixed(4),
        line_total: lineTotal.toFixed(d),
        unit_cost: price.mul(Dec.ONE.sub(ln.margin)).div(ln.quantity).round(4).toFixed(4),
        _total: lineTotal,
      };
    });
    exact.set(term, exactLines);
    const order = (k: string) => (k === GOODS ? -1 : ELEMENT_ORDER.indexOf(k as CostElementCode));
    const components = [...comps.entries()]
      .sort((a, b) => order(a[0]) - order(b[0]))
      .map(([code, [stage, amount, isPct]]) => ({ code, stage, label: COST_ELEMENT_LABELS[code] ?? code, amount: money(amount), percent: isPct }));
    const priceTotal = sum(lineReads.map((l) => l._total));
    const costTotal = sum(components.filter((c) => !c.percent).map((c) => c.amount));
    const percentTotal = sum(components.filter((c) => c.percent).map((c) => c.amount));
    const marginAmount = priceTotal.sub(costTotal).sub(percentTotal);
    return {
      incoterm: term,
      selected: term === data.incoterm,
      lines: lineReads.map(({ _total: _unused, ...rest }) => rest),
      components: components.map((c) => ({ ...c, amount: c.amount.toFixed(d) })),
      cost_total: costTotal.toFixed(d),
      percent_total: percentTotal.toFixed(d),
      price_total: priceTotal.toFixed(d),
      margin_amount: marginAmount.toFixed(d),
      margin_pct: pctOf(marginAmount, priceTotal),
      incentives: [],
      incentives_total: Dec.ZERO.toFixed(d),
      margin_with_incentives: marginAmount.toFixed(d),
      margin_with_incentives_pct: pctOf(marginAmount, priceTotal),
    };
  });

  const fob = dec(ladder.find((t) => t.incoterm === "FOB")!.price_total);
  const incentives = data.incentives ?? [];
  const withIncentives = ladder.map((t) => {
    if (t.incoterm === "EXW" || !incentives.length) return t;
    const found = incentives.map((i) => ({ code: i.code, name: i.name, rate_pct: dec(i.rate_pct).toString(), amount: money(fob.mul(i.rate_pct).div(HUNDRED)) }));
    const total = sum(found.map((f) => f.amount));
    const withInc = dec(t.margin_amount).add(total);
    return {
      ...t,
      incentives: found.map((f) => ({ ...f, amount: f.amount.toFixed(d) })),
      incentives_total: total.toFixed(d),
      margin_with_incentives: withInc.toFixed(d),
      margin_with_incentives_pct: pctOf(withInc, dec(t.price_total)),
    };
  });

  return {
    read: {
      currency: data.currency,
      minor_units: d,
      ladder: withIncentives,
      margins: lines.map((ln) => ({ ref: ln.ref, margin_pct: ln.margin.mul(HUNDRED).round(2).toFixed(2), from_target: ln.fromTarget })),
      fx: [...fx.used.values()].map((r) => ({ base: r.base, quote: r.quote, rate: dec(r.rate).toString(), rate_date: r.rate_date ?? null, source: r.source ?? "given" })),
    },
    exact,
  };
}

/**
 * What applying a sheet writes onto a draft quotation (backend `_apply`): each line's goods price
 * and cost per unit (4 decimals) at the quotation's term, with freight and insurance pulled out as
 * the quotation's own charges when its term carries them separately.
 */
export function applyLadder(
  outcome: CostingOutcome,
  incoterm: IncotermCode | null,
  quantities: readonly DecLike[],
  currency: string,
  rules: { separateFreight: boolean; separateInsurance: boolean },
): { lines: { unit_price: string; unit_cost: string }[]; freight_amount: string | null; insurance_amount: string | null } {
  const term = incoterm ?? "FOB";
  const exactLines = outcome.exact.get(term) ?? [];
  let freight = Dec.ZERO;
  let insurance = Dec.ZERO;
  const lines = exactLines.map((ln, i) => {
    const f = rules.separateFreight ? ln.by_stage.get("carriage") ?? Dec.ZERO : Dec.ZERO;
    const ins = rules.separateInsurance ? ln.by_stage.get("insurance") ?? Dec.ZERO : Dec.ZERO;
    freight = freight.add(f);
    insurance = insurance.add(ins);
    const qty = dec(quantities[i]);
    return {
      unit_price: ln.exact_price.sub(f).sub(ins).div(qty).round(4).toFixed(4),
      unit_cost: ln.exact_cost.sub(f).sub(ins).div(qty).round(4).toFixed(4),
    };
  });
  const d = digits(currency);
  return {
    lines,
    freight_amount: rules.separateFreight ? freight.round(d).toFixed(d) : null,
    insurance_amount: rules.separateInsurance && insurance.isPositive() ? insurance.round(d).toFixed(d) : null,
  };
}
