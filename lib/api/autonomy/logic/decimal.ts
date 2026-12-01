/**
 * Exact decimal arithmetic on the API's decimal strings ("12450.00", "0.9731"), with BigInt fixed point.
 * Confidence thresholds, approval limits, policy amount caps and costs never pass through a float.
 */

const B = (n: number) => BigInt(n);
const pow10 = (e: number) => BigInt("1" + "0".repeat(e));
const SCALE = 12;
const FACTOR = pow10(SCALE);
const PATTERN = /^\s*([+-])?(\d*)(?:\.(\d*))?\s*$/;

export function isDecimal(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const m = PATTERN.exec(value);
  return !!m && (m[2] !== "" || (m[3] ?? "") !== "");
}

/** The value × 10^12 as a BigInt; throws on anything that isn't a plain decimal string. */
export function toFixed(value: string | number): bigint {
  const s = typeof value === "number" ? numberToString(value) : value;
  const m = PATTERN.exec(s);
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) throw new Error(`Not a decimal: "${s}"`);
  const [, sign, int, frac = ""] = m;
  const padded = (frac + "0".repeat(SCALE)).slice(0, SCALE);
  const units = BigInt(int || "0") * FACTOR + BigInt(padded || "0");
  return sign === "-" ? -units : units;
}

function numberToString(n: number): string {
  if (!Number.isFinite(n)) throw new Error(`Not a finite number: ${n}`);
  return n.toFixed(SCALE).replace(/\.?0+$/, "") || "0";
}

/** Back to a decimal string with exactly `decimals` places (half-up rounding). */
export function fromFixed(units: bigint, decimals = 2): string {
  const negative = units < B(0);
  let abs = negative ? -units : units;
  const drop = pow10(SCALE - decimals);
  abs = (abs + drop / B(2)) / drop;
  const s = abs.toString().padStart(decimals + 1, "0");
  const out = decimals > 0 ? `${s.slice(0, -decimals)}.${s.slice(-decimals)}` : s;
  return negative && abs !== B(0) ? `-${out}` : out;
}

export function compareDecimal(a: string | number, b: string | number): -1 | 0 | 1 {
  const x = toFixed(a);
  const y = toFixed(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function addDecimal(values: (string | number)[], decimals = 2): string {
  return fromFixed(values.reduce<bigint>((s, v) => s + toFixed(v), B(0)), decimals);
}

/** a / b, exact to `decimals` places (half-up). b = 0 → null. */
export function divideDecimal(a: string | number, b: string | number, decimals = 4): string | null {
  const y = toFixed(b);
  if (y === B(0)) return null;
  const x = toFixed(a);
  // (x / y) in fixed point = x * FACTOR / y
  const q = (x * FACTOR * B(10)) / y; // one guard digit for rounding
  const rounded = q >= B(0) ? (q + B(5)) / B(10) : (q - B(5)) / B(10);
  return fromFixed(rounded, decimals);
}

/** A ratio string ("0.9731") as a whole percent number for display (97), rounded half-up. */
export function ratioToPercent(ratio: string | null | undefined, decimals = 0): number | null {
  if (ratio === null || ratio === undefined || !isDecimal(ratio)) return null;
  return Number(fromFixed(toFixed(ratio) * B(100), decimals));
}
