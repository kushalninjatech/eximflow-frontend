/**
 * Exact decimal arithmetic on strings for the AI admin, regulatory watch and exception planner domains.
 * Values travel as decimal strings ("12.5", "-0.0042"); nothing passes through a float. Internally a value is a
 * bigint scaled by 10^SCALE, and results are rounded half away from zero to the decimals asked for.
 */

/** Internal precision: 12 places covers USD costs per token (backend NUMERIC(18,8)) and usage quantities (18,4). */
const SCALE = 12;
const TEN = BigInt(10);
const ONE = TEN ** BigInt(SCALE);

const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?$/;

export function isDecimal(value: string): boolean {
  return DECIMAL.test(value.trim());
}

/** "12.5" → 12500000000000n (scaled). Throws on anything that isn't a plain decimal. */
export function parse(value: string): bigint {
  const m = DECIMAL.exec(value.trim());
  if (!m) throw new Error(`Not a decimal: "${value}"`);
  const [, sign, int, frac = ""] = m;
  const fracPart = frac.length > SCALE ? frac.slice(0, SCALE) : frac.padEnd(SCALE, "0");
  const scaled = BigInt(int) * ONE + BigInt(fracPart || "0");
  return sign === "-" ? -scaled : scaled;
}

function roundTo(scaled: bigint, decimals: number): bigint {
  const drop = SCALE - decimals;
  if (drop <= 0) return scaled;
  const unit = TEN ** BigInt(drop);
  const q = scaled / unit;
  const r = scaled % unit;
  const half = unit / BigInt(2);
  const abs = r < BigInt(0) ? -r : r;
  if (abs >= half) return (q + (scaled < BigInt(0) ? BigInt(-1) : BigInt(1))) * unit;
  return q * unit;
}

/** Scaled bigint → string with exactly `decimals` places (rounded half away from zero). */
export function format(scaled: bigint, decimals = 2): string {
  const rounded = roundTo(scaled, decimals);
  const neg = rounded < BigInt(0);
  const abs = neg ? -rounded : rounded;
  const int = abs / ONE;
  const frac = (abs % ONE).toString().padStart(SCALE, "0").slice(0, decimals);
  const out = decimals > 0 ? `${int}.${frac}` : `${int}`;
  return neg && /[1-9]/.test(out) ? `-${out}` : out;
}

/** Trim trailing zeros: "12.500" → "12.5", "3.000" → "3". */
export function trim(value: string): string {
  if (!value.includes(".")) return value;
  const out = value.replace(/0+$/, "").replace(/\.$/, "");
  return out === "-0" ? "0" : out;
}

export function add(values: readonly string[], decimals = 2): string {
  return format(values.reduce((s, v) => s + parse(v), BigInt(0)), decimals);
}

export function subtract(a: string, b: string, decimals = 2): string {
  return format(parse(a) - parse(b), decimals);
}

export function multiply(a: string, b: string, decimals = 2): string {
  return format((parse(a) * parse(b)) / ONE, decimals);
}

/** a / b rounded to `decimals`. Division by zero returns null. */
export function divide(a: string, b: string, decimals = 2): string | null {
  const d = parse(b);
  if (d === BigInt(0)) return null;
  // one extra place for rounding
  const q = (parse(a) * ONE * TEN) / d;
  return format(roundTo(q, decimals + 1) / TEN, decimals);
}

export function compare(a: string, b: string): -1 | 0 | 1 {
  const x = parse(a);
  const y = parse(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function isZero(a: string): boolean {
  return parse(a) === BigInt(0);
}

export function isNegative(a: string): boolean {
  return parse(a) < BigInt(0);
}

/** part / whole × 100, rounded to `decimals`. Null when the whole is zero. */
export function percent(part: string, whole: string, decimals = 1): string | null {
  const d = divide(multiply(part, "100", SCALE), whole, decimals);
  return d;
}

/** Round up (towards +∞) to a multiple of `step`: roundUpTo("2.31", "0.1") → "2.4". */
export function roundUpTo(value: string, step: string): string {
  const v = parse(value);
  const s = parse(step);
  if (s <= BigInt(0)) throw new Error("step must be positive");
  const q = v / s;
  const exact = q * s === v;
  const up = exact ? q : v > BigInt(0) ? q + BigInt(1) : q;
  const places = step.includes(".") ? step.split(".")[1].length : 0;
  return format(up * s, places);
}

export function max(values: readonly string[]): string | null {
  if (!values.length) return null;
  return values.reduce((m, v) => (compare(v, m) > 0 ? v : m));
}
