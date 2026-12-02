/**
 * Pure product logic the screens and the mock adapter share: CAS and HS checks, unit conversion, packing
 * arithmetic, dangerous-goods checks, guards and view-model mappers. Ports of the backend's
 * app/validators/cas.py, app/validators/hs.py, app/services/product_units.py and packing_math.py, so the UI
 * says the same thing the API would before the person saves.
 *
 * Every user-facing message is a catalogue key in the `products` namespace (`products.errors.<code>`), with
 * the params it needs; screens translate it with useT().
 */
import { add, cmp, dec, div, isZero, mul, quantize, sub, toFixed, toInteger, toPlain, tryDec, type Dec, type DecInput } from "./decimal";
import type { DGInfoRead, DGInfoWrite, PackingCreate, PackingRead, ProductCategory, ProductCreate, ProductRead, UnitKind, UnitRead } from "./types";

/** A problem in the products namespace: `products.errors.<code>` with params. */
export interface Issue {
  code: string;
  field?: string;
  params?: Record<string, string>;
}

/* ================================================================ CAS registry numbers */

const CAS_PREFIX = /^\s*(?:cas(?:\s*(?:rn|no\.?|number|#))?\s*:?\s*)/i;
const CAS_SHAPED = /^[0-9]{2,7}-[0-9]{2}-[0-9]$/;

/** The check digit for the digits before it: each digit × its position from the right, sum mod 10. */
export function casCheckDigit(body: string): number {
  let total = 0;
  [...body].reverse().forEach((d, i) => (total += Number(d) * (i + 1)));
  return total % 10;
}

/** "CAS 7732 18 5" / "7732185" → "7732-18-5"; null when it isn't a CAS shape. Misplaced hyphens are refused. */
export function normalizeCas(raw: string): string | null {
  const text = raw.replace(CAS_PREFIX, "").trim();
  if (!/^[\x00-\x7f]*$/.test(text)) return null;
  if (text.includes("-")) {
    const candidate = text.replace(/\s+/g, "");
    return CAS_SHAPED.test(candidate) ? candidate : null;
  }
  const digits = text.replace(/[\s-]+/g, "");
  if (!/^[0-9]{5,10}$/.test(digits)) return null;
  return `${digits.slice(0, -3)}-${digits.slice(-3, -1)}-${digits.slice(-1)}`;
}

export type CasResult = { ok: true; value: string } | { ok: false; issue: Issue };

export function validateCas(raw: string): CasResult {
  if (!raw.trim()) return { ok: false, issue: { code: "cas_required", field: "cas_number" } };
  const value = normalizeCas(raw);
  if (!value) return { ok: false, issue: { code: "cas_format", field: "cas_number" } };
  const body = value.slice(0, -2).replace(/-/g, "");
  const expected = casCheckDigit(body);
  const actual = Number(value.slice(-1));
  if (expected !== actual) {
    return { ok: false, issue: { code: "cas_check_digit", field: "cas_number", params: { expected: String(expected), actual: String(actual) } } };
  }
  return { ok: true, value };
}

/* ================================================================ HS codes */

export const HS_CODE = /^\d{4,12}$/;

/** Digits only ("8471.30.00" → "84713000"). */
export function normalizeHs(raw: string): string {
  return raw.replace(/[\s.\-]/g, "");
}

/** '84713000' → '8471.30.00'; '8471300010' → '8471.30.00.10' (backend `format_hs_code`). */
export function formatHs(code: string | null | undefined): string {
  if (!code) return "";
  const c = normalizeHs(code);
  const parts = [c.slice(0, 4)];
  for (let i = 4; i < c.length; i += 2) parts.push(c.slice(i, i + 2));
  return parts.filter(Boolean).join(".");
}

export function hsChapter(code: string | null | undefined): string | null {
  const c = code ? normalizeHs(code) : "";
  return c.length >= 2 ? c.slice(0, 2) : null;
}

export function hs6(code: string | null | undefined): string | null {
  const c = code ? normalizeHs(code) : "";
  return c.length >= 6 ? c.slice(0, 6) : null;
}

/** Product HS code on create/update: 4–12 digits after removing dots and spaces. */
export function validateHs(raw: string | null | undefined): Issue | null {
  if (!raw) return null;
  return HS_CODE.test(normalizeHs(raw)) ? null : { code: "hs_format", field: "hs_code" };
}

/** A national tariff code (ITC-HS 8, HTS 10, CN 8…): digits, dots, spaces and hyphens, 4–20 long (ClassificationWrite). */
export function validateTariffCode(raw: string, field: "export_code" | "import_code"): Issue | null {
  if (!/^[0-9 .\-]{4,20}$/.test(raw)) return { code: "tariff_format", field };
  return null;
}

/** Warning when a national code doesn't start with the product's HS code (backend `hs6_differs`). */
export function hs6Differs(nationalCode: string, productHs: string | null | undefined): boolean {
  const own = hs6(productHs);
  if (!own) return false;
  return !normalizeHs(nationalCode).startsWith(own.slice(0, Math.min(6, own.length)));
}

/* ================================================================ units (UN/ECE Rec 20) */

export interface UnitFacts {
  code: string;
  kind: UnitKind | string;
  /** Fixed factor to the kind's base (KGM, MTR, MTQ, C62…); null for packaging units (a bag has no fixed size). */
  factor: Dec | null;
}

export function unitFacts(units: readonly UnitRead[]): Map<string, UnitFacts> {
  return new Map(units.map((u) => [u.code, { code: u.code, kind: u.kind, factor: tryDec(u.factor_to_base) }]));
}

/** How many `b` one `a` is, when both have fixed factors in the same kind. */
export function fixedRatio(a: UnitFacts | undefined, b: UnitFacts | undefined): Dec | null {
  if (!a || !b || a.kind !== b.kind || !a.factor || !b.factor) return null;
  return div(a.factor, b.factor, 24);
}

/**
 * Converts quantities of one product between units (backend `UnitConverter`): the base itself; a typed
 * conversion; a fixed SI ratio to the base; a fixed ratio to a unit with a typed conversion.
 */
export class UnitConverter {
  constructor(
    readonly base: string,
    private readonly conversions: ReadonlyMap<string, Dec>,
    private readonly reference: ReadonlyMap<string, UnitFacts>,
  ) {}

  static of(base: string, conversions: readonly { unit: string; factor: DecInput }[], reference: ReadonlyMap<string, UnitFacts>): UnitConverter {
    return new UnitConverter(base, new Map(conversions.map((c) => [c.unit, dec(c.factor)])), reference);
  }

  /** How many base units one `unit` is; null when not convertible. */
  factor(unit: string): Dec | null {
    if (unit === this.base) return dec(1);
    const typed = this.conversions.get(unit);
    if (typed) return typed;
    const facts = this.reference.get(unit);
    const direct = fixedRatio(facts, this.reference.get(this.base));
    if (direct) return direct;
    for (const [code, f] of this.conversions) {
      const ratio = fixedRatio(facts, this.reference.get(code));
      if (ratio) return mul(ratio, f);
    }
    return null;
  }

  convertible(unit: string): boolean {
    return this.factor(unit) !== null;
  }

  /** `quantity` of `from` in `to`; null when either unit doesn't convert. Exact to 12 places. */
  convert(quantity: DecInput, from: string, to: string): Dec | null {
    if (from === to) return dec(quantity);
    const a = this.factor(from);
    const b = this.factor(to);
    if (!a || !b) return null;
    return div(mul(quantity, a), b, 12);
  }
}

/**
 * Check typed conversions before PUT /products/{id}/units (backend `check_conversions`): unknown unit, the
 * base itself, duplicates, factor missing where none is fixed, factor contradicting a fixed one, two typed
 * units of one kind that disagree. Returns the complete map (fixed ones filled in) and the issues.
 */
export function checkConversions(
  base: string,
  rows: readonly { unit: string; factor?: DecInput | null }[],
  reference: ReadonlyMap<string, UnitFacts>,
): { conversions: Map<string, Dec>; issues: Issue[] } {
  const out = new Map<string, Dec>();
  const issues: Issue[] = [];
  const baseFacts = reference.get(base);
  rows.forEach((row, i) => {
    const field = `conversions.${i}.factor`;
    const facts = reference.get(row.unit);
    if (!facts) return void issues.push({ code: "unit_unknown", field: `conversions.${i}.unit`, params: { unit: row.unit } });
    if (row.unit === base) return void issues.push({ code: "unit_is_base", field: `conversions.${i}.unit`, params: { unit: row.unit } });
    if (out.has(row.unit)) return void issues.push({ code: "unit_duplicate", field: `conversions.${i}.unit`, params: { unit: row.unit } });
    const factor = row.factor === undefined || row.factor === null || row.factor === "" ? null : tryDec(row.factor);
    if (row.factor !== undefined && row.factor !== null && row.factor !== "" && !factor) return void issues.push({ code: "factor_positive", field });
    const fixed = fixedRatio(facts, baseFacts);
    if (fixed) {
      const expected = quantize(fixed, 12);
      if (factor && cmp(quantize(factor, 12), expected) !== 0) {
        return void issues.push({ code: "factor_fixed", field, params: { unit: row.unit, expected: toPlain(expected), base } });
      }
      out.set(row.unit, expected);
      return;
    }
    if (!factor) return void issues.push({ code: "factor_required", field, params: { unit: row.unit, base } });
    if (cmp(factor, 0) <= 0) return void issues.push({ code: "factor_positive", field });
    out.set(row.unit, factor);
  });
  const units = [...out.keys()].sort();
  for (let i = 0; i < units.length; i++) {
    for (let j = i + 1; j < units.length; j++) {
      const a = units[i];
      const b = units[j];
      const ratio = fixedRatio(reference.get(a), reference.get(b));
      if (!ratio) continue;
      const expected = quantize(mul(ratio, out.get(b)!), 12);
      if (cmp(quantize(out.get(a)!, 12), expected) !== 0) {
        issues.push({ code: "factor_disagrees", field: `conversions.${rows.findIndex((r) => r.unit === a)}.factor`, params: { unit: a, expected: toPlain(expected), base, other: b } });
      }
    }
  }
  return { conversions: out, issues };
}

/* ================================================================ packing arithmetic */

export const WEIGHT_PLACES = 4;
export const CBM_PLACES = 6;

/** Metres per length unit (UN/ECE codes) for volume; the reference table is the source in http mode. */
export const METRES_PER: Record<string, string> = { MTR: "1", CMT: "0.01", MMT: "0.001", INH: "0.0254", FOT: "0.3048" };
/** Kilograms per weight unit. */
export const KG_PER: Record<string, string> = { KGM: "1", GRM: "0.001", TNE: "1000", LBR: "0.45359237" };

export interface Weights {
  net: Dec | null;
  tare: Dec | null;
  gross: Dec | null;
}

export type WeightsResult = { ok: true; weights: Weights } | { ok: false; issue: Issue };

/** Fill the third weight from the other two (gross = net + tare); all three must agree. */
export function resolveWeights(net: DecInput | null | undefined, tare: DecInput | null | undefined, gross: DecInput | null | undefined): WeightsResult {
  const n = tryDec(net ?? null);
  const t = tryDec(tare ?? null);
  const g = tryDec(gross ?? null);
  if (n && t && g) {
    const expected = add(n, t);
    if (cmp(expected, g) !== 0) return { ok: false, issue: { code: "weights_disagree", field: "gross_weight", params: { expected: toPlain(expected) } } };
    return { ok: true, weights: { net: n, tare: t, gross: g } };
  }
  if (n && t) return { ok: true, weights: { net: n, tare: t, gross: add(n, t) } };
  if (n && g) {
    if (cmp(g, n) < 0) return { ok: false, issue: { code: "gross_below_net", field: "gross_weight" } };
    return { ok: true, weights: { net: n, tare: sub(g, n), gross: g } };
  }
  if (t && g) {
    if (cmp(g, t) <= 0) return { ok: false, issue: { code: "gross_below_tare", field: "gross_weight" } };
    return { ok: true, weights: { net: sub(g, t), tare: t, gross: g } };
  }
  return { ok: true, weights: { net: n, tare: t, gross: g } };
}

/** Cubic metres of a box in a length unit, 6 decimals half up; null for a unit we can't measure in. */
export function volumeCbm(length: DecInput, width: DecInput, height: DecInput, unit: string, metresPer: Record<string, string> = METRES_PER): Dec | null {
  const m = metresPer[unit];
  if (!m) return null;
  const value = mul(mul(mul(length, m), mul(width, m)), mul(height, m));
  return quantize(value, CBM_PLACES);
}

export interface PackingSpec {
  quantity_per_package: DecInput;
  net_weight?: DecInput | null;
  tare_weight?: DecInput | null;
  gross_weight?: DecInput | null;
  weight_unit?: string | null;
  volume_cbm?: DecInput | null;
  packages_per_pallet?: number | null;
  container_fill?: readonly { container_type: string; packages: number }[];
}

export interface PackingPlan {
  quantity: string;
  packages: number;
  full_packages: number;
  /** What the last package holds when it isn't full (null: all full). */
  last_package_quantity: string | null;
  net_weight: string | null;
  gross_weight: string | null;
  weight_unit: string | null;
  volume_cbm: string | null;
  pallets: number | null;
  /** ISO 6346 type → containers needed. */
  containers: Record<string, number>;
}

function ceilDiv(a: number, b: number): number {
  return Number(toInteger(div(a, b, 12), "up"));
}

/**
 * How `quantity` (in the packing's own unit) packs (backend `plan_packing`): net weight follows the
 * quantity, each package adds its tare; volume, pallets and containers count whole packages.
 */
export function planPacking(spec: PackingSpec, quantity: DecInput): { ok: true; plan: PackingPlan } | { ok: false; issue: Issue } {
  const q = dec(quantity);
  if (cmp(q, 0) <= 0) return { ok: false, issue: { code: "quantity_positive", field: "quantity" } };
  const per = dec(spec.quantity_per_package);
  const full = Number(toInteger(div(q, per, 12), "down"));
  const remainder = sub(q, mul(per, full));
  const hasRemainder = cmp(remainder, 0) > 0;
  const packages = full + (hasRemainder ? 1 : 0);
  const w = resolveWeights(spec.net_weight, spec.tare_weight, spec.gross_weight);
  if (!w.ok) return w;
  const { weights } = w;
  let net: Dec | null = null;
  if (weights.net) net = quantize(div(mul(weights.net, q), per, 24), WEIGHT_PLACES);
  let gross: Dec | null = null;
  if (net && weights.tare) gross = add(net, quantize(mul(weights.tare, packages), WEIGHT_PLACES));
  else if (weights.gross && !hasRemainder) gross = quantize(mul(weights.gross, packages), WEIGHT_PLACES);
  const volume = spec.volume_cbm ? quantize(mul(spec.volume_cbm, packages), CBM_PLACES) : null;
  const pallets = spec.packages_per_pallet ? ceilDiv(packages, spec.packages_per_pallet) : null;
  const containers: Record<string, number> = {};
  for (const fill of [...(spec.container_fill ?? [])].sort((a, b) => a.container_type.localeCompare(b.container_type))) {
    if (fill.packages > 0) containers[fill.container_type] = ceilDiv(packages, fill.packages);
  }
  return {
    ok: true,
    plan: {
      quantity: toPlain(q),
      packages,
      full_packages: full,
      last_package_quantity: hasRemainder ? toPlain(remainder) : null,
      net_weight: net ? toFixed(net) : null,
      gross_weight: gross ? toFixed(gross) : null,
      weight_unit: net || gross ? (spec.weight_unit ?? null) : null,
      volume_cbm: volume ? toFixed(volume) : null,
      pallets,
      containers,
    },
  };
}

/** A packing as a PackingSpec (for planPacking). */
export function specOf(p: PackingRead): PackingSpec {
  return {
    quantity_per_package: p.quantity_per_package,
    net_weight: p.net_weight,
    tare_weight: p.tare_weight,
    gross_weight: p.gross_weight,
    weight_unit: p.weight_unit,
    volume_cbm: p.volume_cbm,
    packages_per_pallet: p.packages_per_pallet,
    container_fill: p.container_fill,
  };
}

export const PACKING_FIELDS = [
  "name",
  "package_type",
  "quantity_per_package",
  "quantity_unit",
  "inner_package_type",
  "inner_count",
  "net_weight",
  "tare_weight",
  "gross_weight",
  "weight_unit",
  "length",
  "width",
  "height",
  "dimension_unit",
  "volume_cbm",
  "packages_per_pallet",
  "container_fill",
  "is_default",
  "notes",
] as const;

type WeightKey = "net_weight" | "tare_weight" | "gross_weight";
const WEIGHT_KEYS: WeightKey[] = ["net_weight", "tare_weight", "gross_weight"];

/**
 * On an update, a weight the person sends wins; the one derived earlier from the others is dropped so it is
 * derived again (sending a new tare recomputes gross, not net). Backend `_rederive`.
 */
export function rederiveWeights<T extends Partial<Record<WeightKey, unknown>>>(merged: T, current: Partial<Record<WeightKey, unknown>>, sent: Partial<Record<WeightKey, unknown>>): T {
  const out = { ...merged };
  const sentKeys = WEIGHT_KEYS.filter((k) => k in sent);
  const allCurrent = WEIGHT_KEYS.every((k) => current[k] !== null && current[k] !== undefined);
  if (!sentKeys.length || !allCurrent) return out;
  const unsent = WEIGHT_KEYS.filter((k) => !(k in sent));
  if (unsent.length === 1) (out as Record<WeightKey, unknown>)[unsent[0]] = null;
  else if (unsent.length === 2 && unsent.includes("gross_weight")) (out as Record<WeightKey, unknown>).gross_weight = null;
  else if (unsent.length === 2) (out as Record<WeightKey, unknown>).tare_weight = null;
  return out;
}

export interface PackingDraft {
  name?: string | null;
  package_type?: string | null;
  quantity_per_package?: DecInput | null;
  quantity_unit?: string | null;
  inner_package_type?: string | null;
  inner_count?: number | null;
  net_weight?: DecInput | null;
  tare_weight?: DecInput | null;
  gross_weight?: DecInput | null;
  weight_unit?: string | null;
  length?: DecInput | null;
  width?: DecInput | null;
  height?: DecInput | null;
  dimension_unit?: string | null;
  packages_per_pallet?: number | null;
  container_fill?: readonly { container_type: string; packages: number }[] | null;
}

export interface PackingCheckContext {
  packageTypes: ReadonlySet<string>;
  containerTypes: ReadonlySet<string>;
  converter: UnitConverter;
  weightUnits?: Record<string, string>;
  lengthUnits?: Record<string, string>;
}

export interface CheckedPacking {
  issues: Issue[];
  /** Derived values (third weight, volume, default units) when the draft is valid. */
  derived: { net_weight: string | null; tare_weight: string | null; gross_weight: string | null; weight_unit: string | null; volume_cbm: string | null; dimension_unit: string | null; quantity_unit: string };
}

const isBlank = (v: unknown) => v === undefined || v === null || v === "";

/** The whole packing check the dialog runs on every change (PRD-04), mirroring `_checked_packing`. */
export function checkPacking(d: PackingDraft, ctx: PackingCheckContext): CheckedPacking {
  const issues: Issue[] = [];
  const weightUnits = ctx.weightUnits ?? KG_PER;
  const lengthUnits = ctx.lengthUnits ?? METRES_PER;
  if (isBlank(d.name) || !String(d.name).trim()) issues.push({ code: "name_required", field: "name" });
  else if (String(d.name).length > 120) issues.push({ code: "name_too_long", field: "name", params: { max: "120" } });
  if (isBlank(d.package_type)) issues.push({ code: "package_type_required", field: "package_type" });
  else if (!ctx.packageTypes.has(String(d.package_type))) issues.push({ code: "package_type_unknown", field: "package_type", params: { code: String(d.package_type) } });
  if (!isBlank(d.inner_package_type) && !ctx.packageTypes.has(String(d.inner_package_type))) {
    issues.push({ code: "package_type_unknown", field: "inner_package_type", params: { code: String(d.inner_package_type) } });
  }
  if (isBlank(d.inner_package_type) !== isBlank(d.inner_count)) issues.push({ code: "inner_incomplete", field: isBlank(d.inner_count) ? "inner_count" : "inner_package_type" });
  if (!isBlank(d.inner_count) && !(Number.isInteger(d.inner_count) && (d.inner_count as number) > 0)) issues.push({ code: "count_positive", field: "inner_count" });
  const qpp = tryDec(d.quantity_per_package ?? null);
  if (!qpp) issues.push({ code: "quantity_required", field: "quantity_per_package" });
  else if (cmp(qpp, 0) <= 0) issues.push({ code: "quantity_positive", field: "quantity_per_package" });
  const quantityUnit = d.quantity_unit || ctx.converter.base;
  if (!ctx.converter.convertible(quantityUnit)) issues.push({ code: "quantity_unit_not_convertible", field: "quantity_unit", params: { unit: quantityUnit, base: ctx.converter.base } });
  if (!isBlank(d.packages_per_pallet) && !(Number.isInteger(d.packages_per_pallet) && (d.packages_per_pallet as number) > 0)) issues.push({ code: "count_positive", field: "packages_per_pallet" });

  const derived: CheckedPacking["derived"] = { net_weight: null, tare_weight: null, gross_weight: null, weight_unit: null, volume_cbm: null, dimension_unit: null, quantity_unit: quantityUnit };
  const weights = [d.net_weight, d.tare_weight, d.gross_weight];
  if (weights.some((w) => !isBlank(w))) {
    const bad = WEIGHT_KEYS.find((k, i) => !isBlank(weights[i]) && (!tryDec(weights[i] as DecInput) || cmp(weights[i] as DecInput, 0) < 0));
    if (bad) issues.push({ code: "weight_invalid", field: bad });
    const unit = d.weight_unit || "KGM";
    if (!weightUnits[unit]) issues.push({ code: "weight_unit_invalid", field: "weight_unit", params: { unit } });
    if (!bad) {
      const r = resolveWeights(d.net_weight, d.tare_weight, d.gross_weight);
      if (!r.ok) issues.push(r.issue);
      else {
        derived.net_weight = r.weights.net ? toPlain(r.weights.net) : null;
        derived.tare_weight = r.weights.tare ? toPlain(r.weights.tare) : null;
        derived.gross_weight = r.weights.gross ? toPlain(r.weights.gross) : null;
      }
    }
    derived.weight_unit = unit;
  }
  const dims = [d.length, d.width, d.height];
  if (dims.some((v) => !isBlank(v))) {
    if (dims.some((v) => isBlank(v))) issues.push({ code: "dimensions_incomplete", field: ["length", "width", "height"][dims.findIndex((v) => isBlank(v))] });
    else if (dims.some((v) => !tryDec(v as DecInput) || cmp(v as DecInput, 0) <= 0)) issues.push({ code: "dimension_invalid", field: ["length", "width", "height"][dims.findIndex((v) => !tryDec(v as DecInput) || cmp(v as DecInput, 0) <= 0)] });
    else {
      const unit = d.dimension_unit || "CMT";
      derived.dimension_unit = unit;
      if (!lengthUnits[unit]) issues.push({ code: "dimension_unit_invalid", field: "dimension_unit", params: { unit } });
      else {
        const v = volumeCbm(d.length!, d.width!, d.height!, unit, lengthUnits);
        if (!v || isZero(v)) issues.push({ code: "volume_too_small", field: "length" });
        else derived.volume_cbm = toFixed(v);
      }
    }
  }
  const kinds = (d.container_fill ?? []).map((c) => c.container_type);
  const dup = kinds.find((k, i) => kinds.indexOf(k) !== i);
  if (dup) issues.push({ code: "container_type_duplicate", field: "container_fill", params: { code: dup } });
  (d.container_fill ?? []).forEach((c, i) => {
    if (!ctx.containerTypes.has(c.container_type)) issues.push({ code: "container_type_unknown", field: `container_fill.${i}.container_type`, params: { code: c.container_type } });
    if (!(Number.isInteger(c.packages) && c.packages > 0 && c.packages <= 1_000_000)) issues.push({ code: "count_positive", field: `container_fill.${i}.packages` });
  });
  return { issues, derived };
}

/* ================================================================ dangerous goods */

export const IMDG_CLASS = /^[1-9](\.[1-6])?$/;
/** Classes whose dangerous goods are not assigned a packing group (IMDG Code 2.0.1.3). */
const NO_PACKING_GROUP = new Set(["1", "2", "5.2", "6.2", "7"]);
const NO_PG_PREFIX = ["1.", "2."];

export function usesPackingGroup(imdgClass: string): boolean {
  if (NO_PACKING_GROUP.has(imdgClass)) return false;
  return !NO_PG_PREFIX.some((p) => imdgClass.startsWith(p));
}

export interface DgCheck {
  /** Block saving (the API would answer 422). */
  errors: Issue[];
  /** Worth a second look; saving is allowed. */
  warnings: Issue[];
}

/** DG form check (PRD-03d): the API's constraints as errors, IMDG plausibility as warnings. */
export function checkDangerousGoods(w: Partial<DGInfoWrite>): DgCheck {
  const errors: Issue[] = [];
  const warnings: Issue[] = [];
  if (!w.un_number || !/^\d{4}$/.test(w.un_number)) errors.push({ code: "un_number_format", field: "un_number" });
  if (!w.proper_shipping_name?.trim()) errors.push({ code: "psn_required", field: "proper_shipping_name" });
  else if (w.proper_shipping_name.length > 300) errors.push({ code: "psn_too_long", field: "proper_shipping_name", params: { max: "300" } });
  if (!w.imdg_class || !IMDG_CLASS.test(w.imdg_class)) errors.push({ code: "imdg_class_format", field: "imdg_class" });
  (w.subsidiary_risks ?? []).forEach((r, i) => {
    if (!IMDG_CLASS.test(r)) errors.push({ code: "imdg_class_format", field: `subsidiary_risks.${i}` });
    else if (r === w.imdg_class) warnings.push({ code: "subsidiary_is_primary", field: `subsidiary_risks.${i}`, params: { cls: r } });
  });
  if (w.ems && w.ems.length > 20) errors.push({ code: "ems_too_long", field: "ems", params: { max: "20" } });
  const fp = w.flash_point_c === undefined || w.flash_point_c === null || w.flash_point_c === "" ? null : tryDec(w.flash_point_c);
  if (w.flash_point_c !== undefined && w.flash_point_c !== null && w.flash_point_c !== "" && !fp) errors.push({ code: "flash_point_invalid", field: "flash_point_c" });
  if (w.imdg_class && IMDG_CLASS.test(w.imdg_class)) {
    const pgUsed = usesPackingGroup(w.imdg_class);
    if (pgUsed && !w.packing_group) warnings.push({ code: "packing_group_expected", field: "packing_group", params: { cls: w.imdg_class } });
    if (!pgUsed && w.packing_group) warnings.push({ code: "packing_group_not_used", field: "packing_group", params: { cls: w.imdg_class } });
    if (w.imdg_class === "3" && !fp) warnings.push({ code: "flash_point_expected", field: "flash_point_c" });
    // Class 3 is flammable liquids: flash point not above 60 °C (IMDG 2.3.1.2).
    if (w.imdg_class === "3" && fp && cmp(fp, 60) > 0) warnings.push({ code: "flash_point_high_for_class_3", field: "flash_point_c" });
  }
  if (w.ems && !/^F-[A-J],\s?S-[A-Z]$/.test(w.ems.trim())) warnings.push({ code: "ems_format", field: "ems" });
  return { errors, warnings };
}

/** "UN1993 · Class 3 (6.1) · PG III · Marine pollutant" as parts the screen joins with its separator. */
export function dgSummaryParts(dg: Pick<DGInfoRead, "un_number" | "imdg_class" | "subsidiary_risks" | "packing_group" | "marine_pollutant">): string[] {
  const cls = dg.subsidiary_risks.length ? `${dg.imdg_class} (${dg.subsidiary_risks.join(", ")})` : dg.imdg_class;
  const parts = [`UN${dg.un_number}`, cls];
  if (dg.packing_group) parts.push(`PG ${dg.packing_group}`);
  if (dg.marine_pollutant) parts.push("MP");
  return parts;
}

/* ================================================================ guards */

/** Permission strings from /me (backend app/core/permissions.py). */
export const PERM = {
  masterRead: "master:read",
  masterWrite: "master:write",
  recordsArchived: "records:archived",
  tradeRead: "trade:read",
  tradeWrite: "trade:write",
  financeRead: "finance:read",
  financeWrite: "finance:write",
  approvalsDecide: "approvals:decide",
} as const;

export type Permissions = ReadonlySet<string> | readonly string[];

export function has(perms: Permissions, p: string): boolean {
  return Array.isArray(perms) ? perms.includes(p) : (perms as ReadonlySet<string>).has(p);
}

export interface ProductGuards {
  canEdit: boolean;
  canArchive: boolean;
  canRestore: boolean;
  canDuplicate: boolean;
  /** Why editing is off, as a catalogue key (`products.guards.<key>`). */
  readOnlyReason: "archived" | "no_permission" | null;
}

/** What the record page offers (PRD-03). Archived products are read-only; only owners/admins restore. */
export function productGuards(p: Pick<ProductRead, "archived_at">, perms: Permissions): ProductGuards {
  const write = has(perms, PERM.masterWrite);
  const archived = !!p.archived_at;
  return {
    canEdit: write && !archived,
    canArchive: write && !archived,
    canRestore: archived && has(perms, PERM.recordsArchived),
    // An archived product can be duplicated to revive a range under a new SKU.
    canDuplicate: write,
    readOnlyReason: archived ? "archived" : write ? null : "no_permission",
  };
}

/* ================================================================ view models */

export const PRODUCT_CATEGORIES: readonly ProductCategory[] = ["chemicals", "pharma", "textiles", "agri", "food", "engineering", "ceramics", "electronics", "other"];

/** A row of the products list (PRD-01) / a card on phones. Labels are catalogue keys. */
export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  categoryKey: `category.${ProductCategory}`;
  hs: string;
  hsChapter: string | null;
  isDg: boolean;
  origin: string | null;
  unit: string;
  archived: boolean;
  isVariant: boolean;
  netWeight: string | null;
  updatedAt: string;
}

export function toProductRow(p: ProductRead): ProductRow {
  return {
    id: p.id,
    sku: p.sku,
    name: p.name,
    categoryKey: `category.${p.category}`,
    hs: formatHs(p.hs_code),
    hsChapter: hsChapter(p.hs_code),
    isDg: p.is_dg,
    origin: p.origin_country,
    unit: p.unit,
    archived: !!p.archived_at,
    isVariant: !!p.variant_of_id,
    netWeight: p.net_weight_per_unit && p.weight_unit ? `${toPlain(p.net_weight_per_unit)} ${p.weight_unit}` : null,
    updatedAt: p.updated_at,
  };
}

/** The group key a product falls in for the board (`group_by`), "none" for missing values like the API. */
export function productGroupKey(p: ProductRead, by: "category" | "hs_chapter" | "dg" | "origin_country"): string {
  switch (by) {
    case "category":
      return p.category;
    case "hs_chapter":
      return hsChapter(p.hs_code) ?? "none";
    case "dg":
      return p.is_dg ? "dg" : "not_dg";
    case "origin_country":
      return p.origin_country ?? "none";
  }
}

/**
 * The PATCH body for a form: only fields that changed, `null` for cleared optional fields. Keeps the audit
 * diff minimal and avoids 412s on fields the person didn't touch.
 */
export function productPatch<T extends Record<string, unknown>>(before: T, after: Partial<T>): Partial<T> {
  const patch: Partial<T> = {};
  for (const [k, v] of Object.entries(after) as [keyof T, T[keyof T]][]) {
    const norm = v === "" ? (null as T[keyof T]) : v;
    if (JSON.stringify(norm ?? null) !== JSON.stringify(before[k] ?? null)) patch[k] = norm;
  }
  return patch;
}

/** A SKU suggestion for "Duplicate as variant": SKU-V2, SKU-V3… not taken yet. */
export function nextVariantSku(sku: string, taken: ReadonlySet<string>): string {
  const base = sku.replace(/-V\d+$/i, "");
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base}-V${n}`.slice(0, 64);
    if (!taken.has(candidate)) return candidate;
  }
  return `${base}-${Date.now()}`.slice(0, 64);
}

export function validateSku(sku: string): Issue | null {
  if (!sku) return { code: "sku_required", field: "sku" };
  if (/\s/.test(sku)) return { code: "sku_spaces", field: "sku" };
  if (sku.length > 64) return { code: "sku_too_long", field: "sku", params: { max: "64" } };
  return null;
}

/** Everything the New product dialog (PRD-02) checks before POST /products. */
export function checkProductDraft(d: { sku?: string; name?: string; unit?: string; hs_code?: string | null; cas_number?: string | null; net_weight_per_unit?: string | null; weight_unit?: string | null }): Issue[] {
  const issues: Issue[] = [];
  const sku = validateSku(d.sku ?? "");
  if (sku) issues.push(sku);
  if (!d.name?.trim()) issues.push({ code: "name_required", field: "name" });
  else if (d.name.length > 300) issues.push({ code: "name_too_long", field: "name", params: { max: "300" } });
  if (!d.unit) issues.push({ code: "unit_required", field: "unit" });
  const hs = validateHs(d.hs_code);
  if (hs) issues.push(hs);
  if (d.cas_number) {
    const cas = validateCas(d.cas_number);
    if (!cas.ok) issues.push(cas.issue);
  }
  if (d.net_weight_per_unit) {
    const w = tryDec(d.net_weight_per_unit);
    if (!w || cmp(w, 0) < 0) issues.push({ code: "weight_invalid", field: "net_weight_per_unit" });
    else if (!d.weight_unit) issues.push({ code: "weight_unit_required", field: "weight_unit" });
  }
  return issues;
}

/* ================================================================ request builders */

/** A POST /products body with the contract's defaults filled in (category "other", not DG). */
export function productCreate(d: Pick<ProductCreate, "sku" | "name" | "unit"> & Partial<ProductCreate>): ProductCreate {
  return { category: "other", is_dg: false, ...d };
}

/** A POST …/packings body with the contract's defaults (not the default packing unless asked). */
export function packingCreate(d: Pick<PackingCreate, "name" | "package_type" | "quantity_per_package"> & Partial<PackingCreate>): PackingCreate {
  return { is_default: false, ...d };
}

/** A PUT …/dangerous-goods body with the contract's defaults (not a marine pollutant, no subsidiary risks). */
export function dgWrite(d: Pick<DGInfoWrite, "un_number" | "proper_shipping_name" | "imdg_class"> & Partial<DGInfoWrite>): DGInfoWrite {
  return { marine_pollutant: false, subsidiary_risks: [], ...d };
}
