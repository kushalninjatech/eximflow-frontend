/**
 * Exact decimal arithmetic for the settings domains (FX rates, approval limits, margin floors, payment
 * terms). Values are decimal strings ("83.3300", "-12.5"); maths runs on BigInt at a fixed internal scale,
 * so nothing is ever a float (CLAUDE.md rule 3). Rounding is half away from zero, like the backend's
 * `ROUND_HALF_UP` on Decimal.
 */
const SCALE = 12;
const TEN = BigInt(10);
const ZERO = BigInt(0);
const FACTOR = TEN ** BigInt(SCALE);
const DECIMAL = /^([+-])?(\d+)?(?:\.(\d+))?$/;

export function isDecimal(value: string | number | null | undefined): boolean {
  if (value === null || value === undefined) return false;
  const s = String(value).trim().replace(/,/g, "");
  if (!s || s === "." || s === "+" || s === "-") return false;
  const m = DECIMAL.exec(s);
  return !!m && (m[2] !== undefined || m[3] !== undefined);
}

/** Parse to scaled units. Accepts "1,075.50" grouping commas and numbers; throws on anything else. */
export function toUnits(value: string | number): bigint {
  const s = String(value).trim().replace(/,/g, "");
  const m = DECIMAL.exec(s);
  if (!m || (m[2] === undefined && m[3] === undefined)) throw new Error(`Not a decimal: "${value}"`);
  const [, sign, int = "0", frac = ""] = m;
  const kept = frac.slice(0, SCALE).padEnd(SCALE, "0");
  let units = BigInt(int) * FACTOR + BigInt(kept);
  if (frac.length > SCALE && Number(frac[SCALE]) >= 5) units += BigInt(1);
  return sign === "-" ? -units : units;
}

function roundUnits(units: bigint, decimals: number): bigint {
  if (decimals >= SCALE) return units;
  const step = TEN ** BigInt(SCALE - decimals);
  const neg = units < ZERO;
  const abs = neg ? -units : units;
  const rem = abs % step;
  let q = abs - rem;
  if (rem * BigInt(2) >= step) q += step;
  return neg ? -q : q;
}

/** Scaled units → decimal string with exactly `decimals` places. */
export function fromUnits(units: bigint, decimals = 2): string {
  const rounded = roundUnits(units, decimals);
  const neg = rounded < ZERO;
  const abs = neg ? -rounded : rounded;
  const int = abs / FACTOR;
  const frac = (abs % FACTOR).toString().padStart(SCALE, "0").slice(0, decimals);
  const out = `${int.toString()}${decimals > 0 ? `.${frac}` : ""}`;
  return neg && /[1-9]/.test(out) ? `-${out}` : out;
}

/** Drop trailing zeros: "83.330000" → "83.33", "100.00" → "100". */
export function trimDecimal(value: string): string {
  if (!value.includes(".")) return value;
  return value.replace(/\.?0+$/, "");
}

export function round(value: string | number, decimals: number): string {
  return fromUnits(toUnits(value), decimals);
}

export function add(...values: (string | number)[]): string {
  return trimDecimal(fromUnits(values.reduce<bigint>((s, v) => s + toUnits(v), ZERO), SCALE));
}

export function sub(a: string | number, b: string | number): string {
  return trimDecimal(fromUnits(toUnits(a) - toUnits(b), SCALE));
}

/** a × b, rounded to `decimals` places (exact and trimmed when `decimals` is left out). */
export function mul(a: string | number, b: string | number, decimals = SCALE): string {
  const product = toUnits(a) * toUnits(b); // scale 2×SCALE
  const q = product / FACTOR; // truncated toward zero
  const rem = product % FACTOR;
  // Half away from zero on the digits dropped from the double-scale product.
  const adj = rem < ZERO ? (-rem * BigInt(2) >= FACTOR ? BigInt(-1) : ZERO) : rem * BigInt(2) >= FACTOR ? BigInt(1) : ZERO;
  const out = fromUnits(q + adj, Math.min(decimals, SCALE));
  return decimals >= SCALE ? trimDecimal(out) : out;
}

/** a ÷ b, rounded to `decimals` places. Throws on division by zero. */
export function div(a: string | number, b: string | number, decimals = 6): string {
  const d = toUnits(b);
  if (d === ZERO) throw new Error("Division by zero");
  const n = toUnits(a) * FACTOR;
  let q = n / d;
  const rem = n % d;
  if (rem !== ZERO && (rem < ZERO ? -rem : rem) * BigInt(2) >= (d < ZERO ? -d : d)) q += (n < ZERO) !== (d < ZERO) ? BigInt(-1) : BigInt(1);
  return fromUnits(q, Math.min(decimals, SCALE));
}

export function cmp(a: string | number, b: string | number): -1 | 0 | 1 {
  const x = toUnits(a);
  const y = toUnits(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function isZero(value: string | number): boolean {
  return toUnits(value) === ZERO;
}

export function isNegative(value: string | number): boolean {
  return toUnits(value) < ZERO;
}

/** Sum of decimal strings, `decimals` places. */
export function sum(values: (string | number)[], decimals = 2): string {
  return fromUnits(values.reduce<bigint>((s, v) => s + toUnits(v), ZERO), decimals);
}

/** ISO 4217 minor units for the currencies the product shows most; everything else has 2. */
const MINOR_UNITS: Record<string, number> = { JPY: 0, KRW: 0, VND: 0, CLP: 0, ISK: 0, UGX: 0, XAF: 0, XOF: 0, BHD: 3, KWD: 3, OMR: 3, JOD: 3, TND: 3, IQD: 3, LYD: 3 };

export function minorUnits(currency: string): number {
  return MINOR_UNITS[currency.toUpperCase()] ?? 2;
}
