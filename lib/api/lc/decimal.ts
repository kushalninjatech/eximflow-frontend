/**
 * Exact decimal arithmetic for customs values, LC amounts and bank bills (never floats).
 *
 * A value is a BigInt of units at a scale (`{ u: 125000050n, s: 3 }` = 125000.050). Scales grow as needed, so
 * sums and products are exact; only `div` and `round` round, and they round half away from zero like the
 * backend's `round_money` (ROUND_HALF_UP on Decimal). Used by `lib/api/customs`, `lib/api/lc` and
 * `lib/api/bank-submissions`.
 */
import { currencyMinorUnits } from "@/lib/format";

export interface Dec {
  readonly u: bigint;
  readonly s: number;
}

const ZERO_N = BigInt(0);
const ONE_N = BigInt(1);
const TEN_N = BigInt(10);
const TWO_N = BigInt(2);
const pow10 = (n: number): bigint => TEN_N ** BigInt(n);

const PLAIN = /^([+-])?(\d*)(?:\.(\d*))?$/;

/** Parse a decimal string ("125000.50", "-3", ".5") or a finite number. Grouping separators are refused. */
export function dec(value: string | number | bigint | Dec): Dec {
  if (typeof value === "object") return value;
  if (typeof value === "bigint") return { u: value, s: 0 };
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error(`Not a finite number: ${value}`);
    return dec(Number.isInteger(value) ? value.toFixed(0) : String(value));
  }
  const text = value.trim();
  const m = PLAIN.exec(text);
  if (!m || (!m[2] && !m[3])) throw new Error(`Not a decimal: "${value}"`);
  const [, sign, int = "", frac = ""] = m;
  const u = BigInt((int || "0") + frac);
  return { u: sign === "-" ? -u : u, s: frac.length };
}

/** `dec` that answers null instead of throwing (form input). */
export function tryDec(value: string | number | null | undefined): Dec | null {
  if (value === null || value === undefined || value === "") return null;
  try {
    return dec(value);
  } catch {
    return null;
  }
}

export function isDecimal(value: string | number | null | undefined): boolean {
  return tryDec(value) !== null;
}

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  if (a.s === b.s) return [a.u, b.u, a.s];
  if (a.s > b.s) return [a.u, b.u * pow10(a.s - b.s), a.s];
  return [a.u * pow10(b.s - a.s), b.u, b.s];
}

type In = string | number | Dec;

export function add(a: In, b: In): Dec {
  const [x, y, s] = align(dec(a), dec(b));
  return { u: x + y, s };
}

export function sub(a: In, b: In): Dec {
  const [x, y, s] = align(dec(a), dec(b));
  return { u: x - y, s };
}

export function mul(a: In, b: In): Dec {
  const x = dec(a);
  const y = dec(b);
  return { u: x.u * y.u, s: x.s + y.s };
}

export function neg(a: In): Dec {
  const x = dec(a);
  return { u: -x.u, s: x.s };
}

export function cmp(a: In, b: In): -1 | 0 | 1 {
  const [x, y] = align(dec(a), dec(b));
  return x === y ? 0 : x < y ? -1 : 1;
}

export const eq = (a: In, b: In) => cmp(a, b) === 0;
export const lt = (a: In, b: In) => cmp(a, b) < 0;
export const lte = (a: In, b: In) => cmp(a, b) <= 0;
export const gt = (a: In, b: In) => cmp(a, b) > 0;
export const gte = (a: In, b: In) => cmp(a, b) >= 0;
export const isZero = (a: In) => dec(a).u === ZERO_N;
export const isNegative = (a: In) => dec(a).u < ZERO_N;

export function abs(a: In): Dec {
  const x = dec(a);
  return x.u < ZERO_N ? { u: -x.u, s: x.s } : x;
}

export function max(a: In, b: In): Dec {
  return cmp(a, b) >= 0 ? dec(a) : dec(b);
}

export function min(a: In, b: In): Dec {
  return cmp(a, b) <= 0 ? dec(a) : dec(b);
}

export function sum(values: readonly In[]): Dec {
  return values.reduce<Dec>((acc, v) => add(acc, v), { u: ZERO_N, s: 0 });
}

/** Round to `places` decimals, half away from zero. */
export function round(a: In, places: number): Dec {
  const x = dec(a);
  if (x.s <= places) return { u: x.u * pow10(places - x.s), s: places };
  const step = pow10(x.s - places);
  const negative = x.u < ZERO_N;
  const absU = negative ? -x.u : x.u;
  const q = (absU + step / TWO_N) / step;
  return { u: negative ? -q : q, s: places };
}

/** `a / b` to `places` decimals (half away from zero). Division by zero throws. */
export function div(a: In, b: In, places = 10): Dec {
  const x = dec(a);
  const y = dec(b);
  if (y.u === ZERO_N) throw new Error("Division by zero");
  // x.u/10^x.s ÷ y.u/10^y.s = (x.u · 10^(y.s + places + 1)) / (y.u · 10^x.s) at scale places + 1, then round.
  const num = x.u * pow10(y.s + places + 1);
  const den = y.u * pow10(x.s);
  const q = num / den;
  return round({ u: q, s: places + 1 }, places);
}

/** Exactly `places` decimals ("125000.5" → "125000.50" at 2). */
export function toFixed(a: In, places: number): string {
  const r = round(a, places);
  const negative = r.u < ZERO_N;
  const absU = negative ? -r.u : r.u;
  const digits = absU.toString().padStart(places + 1, "0");
  const int = places ? digits.slice(0, -places) : digits;
  const frac = places ? digits.slice(-places) : "";
  const body = frac ? `${int}.${frac}` : int;
  return negative && absU !== ZERO_N ? `-${body}` : body;
}

/** The exact value with trailing zeros dropped ("125000.500" → "125000.5", "12.000" → "12"). */
export function toPlain(a: In): string {
  const x = dec(a);
  let { u, s } = x;
  while (s > 0 && u % TEN_N === ZERO_N) {
    u /= TEN_N;
    s -= 1;
  }
  return toFixed({ u, s }, s);
}

/** Round to the currency's ISO 4217 minor units (JPY 0, USD 2, KWD 3) and print with exactly that many. */
export function money(a: In, currency: string): string {
  return toFixed(a, currencyMinorUnits(currency));
}

/** `part` as a percentage of `whole`, to `places` decimals ("0" when whole is zero). */
export function percentOf(part: In, whole: In, places = 2): string {
  if (isZero(whole)) return toFixed(0, places);
  return toFixed(div(mul(part, 100), whole, places), places);
}

/** `amount × (100 ± pct) / 100`, exact. */
export function plusPercent(amount: In, pct: In): Dec {
  return div(mul(amount, add(100, pct)), 100, dec(amount).s + dec(pct).s + 2);
}

export const ONE: Dec = { u: ONE_N, s: 0 };
export const ZERO: Dec = { u: ZERO_N, s: 0 };
