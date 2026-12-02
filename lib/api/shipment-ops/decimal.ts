/**
 * Exact decimal arithmetic for weights, volumes and counts (never floats). A value is a BigInt `u` scaled by
 * 10^-s, so "18400.5" is { u: 184005n, s: 1 }. Mirrors Python's `Decimal` as the backend uses it: sums and
 * products are exact, division keeps 28 fractional digits, `quantize` rounds half-up (ROUND_HALF_UP), and
 * `plain` prints like `format(value.normalize(), "f")`.
 *
 *   plain(add(dec("1.5"), dec("2.25")))      // "3.75"
 *   fixed(mul(dec("25"), dec("40")), 4)      // "1000.0000"
 */

export interface Dec {
  readonly u: bigint;
  readonly s: number;
}

const ZERO_N = BigInt(0);
const ONE_N = BigInt(1);
const TWO_N = BigInt(2);
const TEN_N = BigInt(10);
const DIV_PLACES = 28;

const DECIMAL_RE = /^([+-])?(\d*)(?:\.(\d*))?$/;

export type DecInput = Dec | string | number | bigint;

function pow10(n: number): bigint {
  return TEN_N ** BigInt(n);
}

/** True for a plain decimal string ("12", "-0.5", "3.", ".25"). Grouping separators and exponents are refused. */
export function isDecimalString(value: string): boolean {
  const m = DECIMAL_RE.exec(value.trim());
  return !!m && (m[2] ?? "").length + (m[3] ?? "").length > 0;
}

/** Parse a decimal. Numbers are read through their shortest string form (the schema allows `number | string`). */
export function dec(value: DecInput): Dec {
  if (typeof value === "object") return value;
  if (typeof value === "bigint") return { u: value, s: 0 };
  const text = typeof value === "number" ? numberText(value) : value.trim();
  const m = DECIMAL_RE.exec(text);
  if (!m || (m[2] ?? "").length + (m[3] ?? "").length === 0) throw new Error(`Not a decimal: "${value}"`);
  const [, sign, int = "", frac = ""] = m;
  const u = BigInt((int || "0") + frac);
  return { u: sign === "-" ? -u : u, s: frac.length };
}

/** `dec` that returns null for null/undefined/"" and for text that isn't a decimal. */
export function decOrNull(value: DecInput | null | undefined): Dec | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "string" && !isDecimalString(value)) return null;
  if (typeof value === "number" && !Number.isFinite(value)) return null;
  return dec(value);
}

function numberText(n: number): string {
  if (!Number.isFinite(n)) throw new Error(`Not a decimal: ${n}`);
  const s = String(n);
  if (!/e/i.test(s)) return s;
  return n.toFixed(20).replace(/0+$/, "").replace(/\.$/, "");
}

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  if (a.s === b.s) return [a.u, b.u, a.s];
  if (a.s > b.s) return [a.u, b.u * pow10(a.s - b.s), a.s];
  return [a.u * pow10(b.s - a.s), b.u, b.s];
}

export const ZERO: Dec = { u: ZERO_N, s: 0 };

export function add(a: DecInput, b: DecInput): Dec {
  const [x, y, s] = align(dec(a), dec(b));
  return { u: x + y, s };
}

export function sub(a: DecInput, b: DecInput): Dec {
  const [x, y, s] = align(dec(a), dec(b));
  return { u: x - y, s };
}

export function mul(a: DecInput, b: DecInput): Dec {
  const x = dec(a);
  const y = dec(b);
  return { u: x.u * y.u, s: x.s + y.s };
}

/** a ÷ b with `places` fractional digits (half-up). Division by zero throws. */
export function div(a: DecInput, b: DecInput, places = DIV_PLACES): Dec {
  const x = dec(a);
  const y = dec(b);
  if (y.u === ZERO_N) throw new Error("Division by zero");
  // x.u/10^x.s ÷ y.u/10^y.s = (x.u · 10^(y.s + places + 1)) / (y.u · 10^x.s) at scale places+1, then round.
  const num = x.u * pow10(y.s + places + 1);
  const den = y.u * pow10(x.s);
  const q = num / den;
  return quantize({ u: q, s: places + 1 }, places);
}

export function neg(a: DecInput): Dec {
  const x = dec(a);
  return { u: -x.u, s: x.s };
}

export function abs(a: DecInput): Dec {
  const x = dec(a);
  return x.u < ZERO_N ? { u: -x.u, s: x.s } : x;
}

/** -1, 0 or 1. */
export function cmp(a: DecInput, b: DecInput): -1 | 0 | 1 {
  const [x, y] = align(dec(a), dec(b));
  return x < y ? -1 : x > y ? 1 : 0;
}

export const eq = (a: DecInput, b: DecInput) => cmp(a, b) === 0;
export const lt = (a: DecInput, b: DecInput) => cmp(a, b) < 0;
export const lte = (a: DecInput, b: DecInput) => cmp(a, b) <= 0;
export const gt = (a: DecInput, b: DecInput) => cmp(a, b) > 0;
export const gte = (a: DecInput, b: DecInput) => cmp(a, b) >= 0;
export const isZero = (a: DecInput) => dec(a).u === ZERO_N;
export const isNegative = (a: DecInput) => dec(a).u < ZERO_N;

/** Round to `places` fractional digits, half away from zero (Python ROUND_HALF_UP). */
export function quantize(a: DecInput, places: number): Dec {
  const x = dec(a);
  if (x.s === places) return x;
  if (x.s < places) return { u: x.u * pow10(places - x.s), s: places };
  const step = pow10(x.s - places);
  const negative = x.u < ZERO_N;
  const magnitude = negative ? -x.u : x.u;
  let q = magnitude / step;
  if ((magnitude % step) * TWO_N >= step) q += ONE_N;
  return { u: negative ? -q : q, s: places };
}

/** Exact sum; 0 for an empty list. */
export function sum(values: readonly DecInput[]): Dec {
  return values.reduce<Dec>((acc, v) => add(acc, v), ZERO);
}

/** Sum that is null when the list is empty or any value is missing (the backend's `_sum`). */
export function sumOrNull(values: readonly (DecInput | null | undefined)[]): Dec | null {
  if (!values.length || values.some((v) => v === null || v === undefined)) return null;
  return sum(values as DecInput[]);
}

/** The decimal with exactly `places` fractional digits: fixed("12.5", 4) → "12.5000". */
export function fixed(a: DecInput, places: number): string {
  return toText(quantize(a, places));
}

/** Shortest exact text, no exponent and no trailing zeros: "12.5000" → "12.5", "100" → "100". */
export function plain(a: DecInput): string {
  return toText(normalize(dec(a)));
}

/** Drop trailing fractional zeros. */
export function normalize(a: DecInput): Dec {
  let { u, s } = dec(a);
  while (s > 0 && u % TEN_N === ZERO_N) {
    u /= TEN_N;
    s -= 1;
  }
  return { u, s };
}

function toText(x: Dec): string {
  const negative = x.u < ZERO_N;
  const digits = (negative ? -x.u : x.u).toString().padStart(x.s + 1, "0");
  const int = x.s ? digits.slice(0, digits.length - x.s) : digits;
  const frac = x.s ? digits.slice(digits.length - x.s) : "";
  return `${negative ? "-" : ""}${int}${frac ? `.${frac}` : ""}`;
}

export function max(a: DecInput, b: DecInput): Dec {
  return gte(a, b) ? dec(a) : dec(b);
}

export function min(a: DecInput, b: DecInput): Dec {
  return lte(a, b) ? dec(a) : dec(b);
}

/** Whole-number value (rounded half-up) as a JS number, for counts and progress bars only. */
export function toInt(a: DecInput): number {
  return Number(quantize(a, 0).u);
}

/** A 0–1 ratio for progress bars (display only): ratio("12", "40") → 0.3. Null when the base is zero. */
export function ratio(part: DecInput, whole: DecInput): number | null {
  if (isZero(whole)) return null;
  return Number(plain(div(part, whole, 6)));
}
