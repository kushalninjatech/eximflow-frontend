/**
 * Exact decimal arithmetic for money (plan §3.5, backend `app/services/payments/money.py`).
 *
 * Values are decimal strings ("12450.00", "-3.5", "0.0125"); internally a BigInt of units plus a scale, so nothing
 * ever passes through a float. Results come back as canonical strings (no trailing zeros, "0" for zero); use
 * `roundMoney` / `money` when you need the currency's ISO 4217 minor digits ("12450.00", "1500" for JPY,
 * "12.345" for KWD). Rounding is half-up (commercial), once, like the backend.
 *
 *   add("1250.50", "49.5")              // "1300"
 *   convert("1000", "83.3315", "INR")   // "83331.50"
 *   roundMoney("10.005", "USD")         // "10.01"
 *   fitsMinorUnit("10.005", "USD")      // false (the API refuses it)
 */

interface Dec {
  units: bigint;
  scale: number;
}

const ZERO_N = BigInt(0);
const ONE_N = BigInt(1);
const TEN_N = BigInt(10);

const POW: bigint[] = [ONE_N];
function pow10(n: number): bigint {
  while (POW.length <= n) POW.push(POW[POW.length - 1] * TEN_N);
  return POW[n];
}

const DECIMAL_RE = /^([+-])?(\d+)(?:\.(\d*))?$|^([+-])?\.(\d+)$/;

/** A value arithmetic accepts: a decimal string, or a safe integer (counts, days). Floats are refused. */
export type DecimalInput = string | number | bigint;

/** True when `s` is a plain decimal string ("12", "-0.50", ".5"). */
export function isDecimal(s: unknown): s is string {
  return typeof s === "string" && DECIMAL_RE.test(s.trim());
}

function parse(v: DecimalInput): Dec {
  if (typeof v === "bigint") return { units: v, scale: 0 };
  if (typeof v === "number") {
    if (!Number.isSafeInteger(v)) throw new TypeError(`Money must be a decimal string, never a float (${v})`);
    return { units: BigInt(v), scale: 0 };
  }
  const m = DECIMAL_RE.exec(v.trim());
  if (!m) throw new Error(`Not a decimal amount: "${v}"`);
  const sign = m[1] ?? m[4];
  const whole = m[2] ?? "0";
  const frac = m[3] ?? m[5] ?? "";
  const units = BigInt(whole + frac || "0");
  return { units: sign === "-" ? -units : units, scale: frac.length };
}

function rescale(d: Dec, scale: number): bigint {
  return scale >= d.scale ? d.units * pow10(scale - d.scale) : d.units / pow10(d.scale - scale);
}

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  const s = Math.max(a.scale, b.scale);
  return [rescale(a, s), rescale(b, s), s];
}

function toStr(units: bigint, scale: number, minScale = 0): string {
  let u = units;
  let s = scale;
  // Trim trailing zeros down to minScale.
  while (s > minScale && u % TEN_N === ZERO_N) {
    u /= TEN_N;
    s -= 1;
  }
  if (s < minScale) {
    u *= pow10(minScale - s);
    s = minScale;
  }
  const neg = u < ZERO_N;
  const abs = (neg ? -u : u).toString().padStart(s + 1, "0");
  const body = s === 0 ? abs : `${abs.slice(0, abs.length - s)}.${abs.slice(abs.length - s)}`;
  return neg ? `-${body}` : body;
}

/** Divide with half-up rounding (away from zero on .5). */
function divRound(n: bigint, d: bigint): bigint {
  if (d === ZERO_N) throw new RangeError("Division by zero");
  const neg = n < ZERO_N !== d < ZERO_N;
  const an = n < ZERO_N ? -n : n;
  const ad = d < ZERO_N ? -d : d;
  let q = an / ad;
  if ((an % ad) * BigInt(2) >= ad) q += ONE_N;
  return neg ? -q : q;
}

/** Canonical form: "12.50" → "12.5", "-0" → "0". */
export function normalize(v: DecimalInput): string {
  const d = parse(v);
  return toStr(d.units, d.scale);
}

export function add(a: DecimalInput, b: DecimalInput): string {
  const [x, y, s] = align(parse(a), parse(b));
  return toStr(x + y, s);
}

export function sub(a: DecimalInput, b: DecimalInput): string {
  const [x, y, s] = align(parse(a), parse(b));
  return toStr(x - y, s);
}

export function mul(a: DecimalInput, b: DecimalInput): string {
  const x = parse(a);
  const y = parse(b);
  return toStr(x.units * y.units, x.scale + y.scale);
}

/** a ÷ b rounded half-up to `places` decimals (default 10). */
export function div(a: DecimalInput, b: DecimalInput, places = 10): string {
  const x = parse(a);
  const y = parse(b);
  // a/b = (x.units / 10^xs) / (y.units / 10^ys); scale the numerator so the quotient has `places` decimals.
  const n = x.units * pow10(places + y.scale);
  const d = y.units * pow10(x.scale);
  return toStr(divRound(n, d), places);
}

/** -1, 0 or 1. */
export function cmp(a: DecimalInput, b: DecimalInput): -1 | 0 | 1 {
  const [x, y] = align(parse(a), parse(b));
  return x === y ? 0 : x < y ? -1 : 1;
}

export const eq = (a: DecimalInput, b: DecimalInput) => cmp(a, b) === 0;
export const lt = (a: DecimalInput, b: DecimalInput) => cmp(a, b) < 0;
export const lte = (a: DecimalInput, b: DecimalInput) => cmp(a, b) <= 0;
export const gt = (a: DecimalInput, b: DecimalInput) => cmp(a, b) > 0;
export const gte = (a: DecimalInput, b: DecimalInput) => cmp(a, b) >= 0;

export function isZero(a: DecimalInput): boolean {
  return parse(a).units === ZERO_N;
}
export function isNegative(a: DecimalInput): boolean {
  return parse(a).units < ZERO_N;
}
export function isPositive(a: DecimalInput): boolean {
  return parse(a).units > ZERO_N;
}

export function neg(a: DecimalInput): string {
  const d = parse(a);
  return toStr(-d.units, d.scale);
}

export function abs(a: DecimalInput): string {
  const d = parse(a);
  return toStr(d.units < ZERO_N ? -d.units : d.units, d.scale);
}

export function min(a: DecimalInput, b: DecimalInput): string {
  return normalize(cmp(a, b) <= 0 ? a : b);
}

export function max(a: DecimalInput, b: DecimalInput): string {
  return normalize(cmp(a, b) >= 0 ? a : b);
}

/** Exact sum; empty → "0". `null`/`undefined` entries are skipped (amounts hidden or not stated). */
export function sum(values: readonly (DecimalInput | null | undefined)[]): string {
  let units = ZERO_N;
  let scale = 0;
  for (const v of values) {
    if (v === null || v === undefined) continue;
    const d = parse(v);
    if (d.scale > scale) {
      units *= pow10(d.scale - scale);
      scale = d.scale;
    }
    units += rescale(d, scale);
  }
  return toStr(units, scale);
}

/** Round half-up to `places` decimals, keeping exactly that many digits ("10.005", 2 → "10.01"). */
export function round(a: DecimalInput, places: number): string {
  const d = parse(a);
  if (d.scale <= places) return toStr(d.units, d.scale, places);
  return toStr(divRound(d.units, pow10(d.scale - places)), places, places);
}

/** `value × pct / 100`, exact. */
export function percentOf(value: DecimalInput, pct: DecimalInput): string {
  return div(mul(value, pct), 100, 12);
}

/** Share of `part` in `whole` as a percentage rounded to `places` (0 when whole is zero). */
export function share(part: DecimalInput, whole: DecimalInput, places = 1): string {
  if (isZero(whole)) return round("0", places);
  return round(div(mul(part, 100), whole, places + 4), places);
}

// ---------------------------------------------------------------- currencies (ISO 4217 minor units)

/** Minor units that differ from 2 (ISO 4217). */
const MINOR_UNITS: Record<string, number> = {
  BHD: 3, IQD: 3, JOD: 3, KWD: 3, LYD: 3, OMR: 3, TND: 3,
  BIF: 0, CLP: 0, DJF: 0, GNF: 0, ISK: 0, JPY: 0, KMF: 0, KRW: 0, PYG: 0, RWF: 0, UGX: 0, UYI: 0, VND: 0,
  VUV: 0, XAF: 0, XOF: 0, XPF: 0,
  CLF: 4, UYW: 4,
};

/** Decimal places of a currency (2 unless ISO 4217 says otherwise). */
export function minorUnits(currency: string): number {
  return MINOR_UNITS[currency.toUpperCase()] ?? 2;
}

/** The smallest amount of a currency: "0.01", "1" (JPY), "0.001" (KWD). */
export function quantum(currency: string): string {
  const n = minorUnits(currency);
  return n === 0 ? "1" : `0.${"0".repeat(n - 1)}1`;
}

/** Round once, half up, to the currency's minor unit, with exactly that many digits. */
export function roundMoney(amount: DecimalInput, currency: string): string {
  return round(amount, minorUnits(currency));
}

/** Same as `roundMoney`, but refuses an amount that would need rounding (fixtures, mock responses). */
export function money(amount: DecimalInput, currency: string): string {
  if (!fitsMinorUnit(amount, currency)) throw new Error(`${currency} amounts can't have that many decimal places: ${String(amount)}`);
  return roundMoney(amount, currency);
}

/** True when `amount` needs no rounding in `currency` (the API refuses more decimals than the currency has). */
export function fitsMinorUnit(amount: DecimalInput, currency: string): boolean {
  return cmp(amount, roundMoney(amount, currency)) === 0;
}

/** `amount` × `rate` (quote per 1 base), rounded once in the target currency. */
export function convert(amount: DecimalInput, rate: DecimalInput, toCurrency: string): string {
  return roundMoney(mul(amount, rate), toCurrency);
}

/** Quote-currency `amount` ÷ `rate`, rounded once in the base currency. */
export function convertBack(amount: DecimalInput, rate: DecimalInput, toCurrency: string): string {
  if (!isPositive(rate)) throw new RangeError("An exchange rate must be positive");
  return roundMoney(div(amount, rate, minorUnits(toCurrency) + 6), toCurrency);
}

/** 1 / rate to 8 decimals (the backend's RATE_SCALE), for inverse quotes. */
export function invertRate(rate: DecimalInput): string {
  if (!isPositive(rate)) throw new RangeError("An exchange rate must be positive");
  return round(div(1, rate, 12), 8);
}

/** True when `amount` is a well-formed decimal string that is > 0. */
export function isPositiveAmount(amount: unknown): boolean {
  return isDecimal(amount) && isPositive(amount);
}

/** Parse a person's input ("12,450.50", " 1 000 ") into a decimal string, or null. Commas/spaces are grouping. */
export function parseAmountInput(raw: string): string | null {
  const cleaned = raw.replace(/[\s,_']/g, "");
  if (!cleaned) return null;
  return isDecimal(cleaned) ? normalize(cleaned) : null;
}
