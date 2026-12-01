/**
 * Exact decimal arithmetic for prices, quantities, weights and volumes (CLAUDE.md rule 3: never floats).
 *
 * A value is a BigInt coefficient and a scale: `{ c: 12345n, s: 2 }` is 123.45. Results are exact; only
 * `quantize` / `div` round, and they name the rounding mode the way the backend does (Python `Decimal`):
 *   half_up   ROUND_HALF_UP    half away from zero (commercial rounding on documents)
 *   half_even ROUND_HALF_EVEN  banker's rounding
 *   up        ROUND_CEILING    towards +infinity
 *   down      ROUND_FLOOR      towards -infinity
 *
 * Every domain of the products, pricing and purchasing modules uses this one implementation so totals agree.
 */

export interface Dec {
  /** Coefficient: the value times 10^s. */
  readonly c: bigint;
  /** Scale: digits after the decimal point. Never negative. */
  readonly s: number;
}

export type DecInput = Dec | string | number | bigint;
export type RoundingMode = "half_up" | "half_even" | "up" | "down";

const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);

const PATTERN = /^([+-])?(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;

function pow10(n: number): bigint {
  return TEN ** BigInt(n);
}

function isDec(v: unknown): v is Dec {
  return typeof v === "object" && v !== null && typeof (v as Dec).c === "bigint" && typeof (v as Dec).s === "number";
}

/** Whether `raw` is a plain decimal string the API accepts ("12", "-0.25", "1e3"). Grouping commas are not. */
export function isDecimal(raw: string | null | undefined): boolean {
  if (raw === null || raw === undefined) return false;
  const m = PATTERN.exec(raw.trim());
  return !!m && ((m[2] ?? "") + (m[3] ?? "")).length > 0;
}

/** Parse a decimal. Throws on anything that isn't one (use `tryDec` for user input). */
export function dec(v: DecInput): Dec {
  if (isDec(v)) return v;
  if (typeof v === "bigint") return { c: v, s: 0 };
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new Error(`Not a finite number: ${v}`);
    return dec(String(v));
  }
  const m = PATTERN.exec(v.trim());
  if (!m || ((m[2] ?? "") + (m[3] ?? "")).length === 0) throw new Error(`Not a decimal: "${v}"`);
  const [, sign, int = "", frac = "", exp] = m;
  let c = BigInt((int || "0") + frac);
  let s = frac.length;
  if (exp) {
    const e = Number(exp);
    if (e >= s) {
      c *= pow10(e - s);
      s = 0;
    } else s -= e;
  }
  return { c: sign === "-" ? -c : c, s };
}

/** Parse user input; null when it isn't a decimal. */
export function tryDec(v: DecInput | null | undefined): Dec | null {
  if (v === null || v === undefined || v === "") return null;
  try {
    return dec(v);
  } catch {
    return null;
  }
}

function rescale(a: Dec, s: number): bigint {
  return s >= a.s ? a.c * pow10(s - a.s) : a.c / pow10(a.s - s);
}

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  const s = Math.max(a.s, b.s);
  return [rescale(a, s), rescale(b, s), s];
}

export function add(a: DecInput, b: DecInput): Dec {
  const [x, y, s] = align(dec(a), dec(b));
  return { c: x + y, s };
}

export function sub(a: DecInput, b: DecInput): Dec {
  const [x, y, s] = align(dec(a), dec(b));
  return { c: x - y, s };
}

export function mul(a: DecInput, b: DecInput): Dec {
  const x = dec(a);
  const y = dec(b);
  return { c: x.c * y.c, s: x.s + y.s };
}

export function neg(a: DecInput): Dec {
  const x = dec(a);
  return { c: -x.c, s: x.s };
}

export function abs(a: DecInput): Dec {
  const x = dec(a);
  return x.c < ZERO ? { c: -x.c, s: x.s } : x;
}

export function sum(values: readonly DecInput[]): Dec {
  return values.reduce<Dec>((acc, v) => add(acc, v), { c: ZERO, s: 0 });
}

export function cmp(a: DecInput, b: DecInput): -1 | 0 | 1 {
  const [x, y] = align(dec(a), dec(b));
  return x < y ? -1 : x > y ? 1 : 0;
}

export const eq = (a: DecInput, b: DecInput) => cmp(a, b) === 0;
export const lt = (a: DecInput, b: DecInput) => cmp(a, b) < 0;
export const lte = (a: DecInput, b: DecInput) => cmp(a, b) <= 0;
export const gt = (a: DecInput, b: DecInput) => cmp(a, b) > 0;
export const gte = (a: DecInput, b: DecInput) => cmp(a, b) >= 0;

export function sign(a: DecInput): -1 | 0 | 1 {
  const x = dec(a);
  return x.c < ZERO ? -1 : x.c > ZERO ? 1 : 0;
}

export const isZero = (a: DecInput) => sign(a) === 0;

export function max(a: DecInput, b: DecInput): Dec {
  return cmp(a, b) >= 0 ? dec(a) : dec(b);
}

export function min(a: DecInput, b: DecInput): Dec {
  return cmp(a, b) <= 0 ? dec(a) : dec(b);
}

/** n / d rounded to an integer by `mode`. */
function divRound(n: bigint, d: bigint, mode: RoundingMode): bigint {
  if (d === ZERO) throw new Error("Division by zero");
  if (d < ZERO) {
    n = -n;
    d = -d;
  }
  const q = n / d; // truncates toward zero
  const r = n % d;
  if (r === ZERO) return q;
  const negative = n < ZERO;
  switch (mode) {
    case "up":
      return negative ? q : q + ONE;
    case "down":
      return negative ? q - ONE : q;
    case "half_up":
    case "half_even": {
      const twice = (r < ZERO ? -r : r) * TWO;
      const away = negative ? q - ONE : q + ONE;
      if (twice > d) return away;
      if (twice < d) return q;
      if (mode === "half_up") return away;
      return q % TWO === ZERO ? q : away;
    }
  }
}

/** Round to `places` decimals (Python `quantize(Decimal("0.01"), rounding)`). Never drops digits silently. */
export function quantize(a: DecInput, places: number, mode: RoundingMode = "half_up"): Dec {
  const x = dec(a);
  if (places >= x.s) return { c: x.c * pow10(places - x.s), s: places };
  return { c: divRound(x.c, pow10(x.s - places), mode), s: places };
}

/** a / b, rounded to `places` decimals (default 12, enough for unit factors). */
export function div(a: DecInput, b: DecInput, places = 12, mode: RoundingMode = "half_up"): Dec {
  const x = dec(a);
  const y = dec(b);
  if (y.c === ZERO) throw new Error("Division by zero");
  // x/y = (x.c / 10^x.s) / (y.c / 10^y.s); scaled by 10^places.
  const n = x.c * pow10(places + y.s);
  const d = y.c * pow10(x.s);
  return { c: divRound(n, d, mode), s: places };
}

/** a / b as an integer, rounded by `mode` exactly (no intermediate places): how many whole steps fit. */
export function divToInteger(a: DecInput, b: DecInput, mode: RoundingMode): bigint {
  const x = dec(a);
  const y = dec(b);
  if (y.c === ZERO) throw new Error("Division by zero");
  return divRound(x.c * pow10(y.s), y.c * pow10(x.s), mode);
}

/** The integer `mode` gives: ceil / floor / round. */
export function toInteger(a: DecInput, mode: RoundingMode): bigint {
  return quantize(a, 0, mode).c;
}

/** Fixed-point text with exactly `places` decimals, rounded by `mode` (default: the value's own scale). */
export function toFixed(a: DecInput, places?: number, mode: RoundingMode = "half_up"): string {
  const x = places === undefined ? dec(a) : quantize(a, places, mode);
  const negative = x.c < ZERO;
  const digits = (negative ? -x.c : x.c).toString().padStart(x.s + 1, "0");
  const int = digits.slice(0, digits.length - x.s);
  const frac = digits.slice(digits.length - x.s);
  return `${negative ? "-" : ""}${int}${x.s > 0 ? `.${frac}` : ""}`;
}

/** Plain text without trailing zeros ("12.50" → "12.5", "100.000" → "100"), like Python `f"{d.normalize():f}"`. */
export function toPlain(a: DecInput): string {
  const text = toFixed(a);
  if (!text.includes(".")) return text === "-0" ? "0" : text;
  const trimmed = text.replace(/\.?0+$/, "");
  return trimmed === "-0" ? "0" : trimmed;
}

/** Fixed text that keeps at least `minPlaces` decimals but never rounds (for unit prices with 4 stored decimals). */
export function toAtLeast(a: DecInput, minPlaces: number): string {
  const plain = toPlain(a);
  const places = plain.includes(".") ? plain.length - plain.indexOf(".") - 1 : 0;
  return places >= minPlaces ? plain : toFixed(a, minPlaces);
}

/** Decimal places a value carries after trimming trailing zeros ("1.2300" → 2). */
export function placesOf(a: DecInput): number {
  const plain = toPlain(a);
  return plain.includes(".") ? plain.length - plain.indexOf(".") - 1 : 0;
}
