/**
 * Exact decimal arithmetic on the API's decimal strings ("1840000.0000"), with BigInt. Money is never a float
 * (CLAUDE.md rule 3): totals, sums per currency and comparisons go through here, formatting through lib/format.
 */

// The project targets below ES2020, so no BigInt literals.
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);

const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?$/;

interface Scaled {
  value: bigint;
  scale: number;
}

export function isDecimal(s: string | null | undefined): s is string {
  return typeof s === "string" && DECIMAL.test(s.trim());
}

function parse(s: string): Scaled {
  const m = DECIMAL.exec(s.trim());
  if (!m) throw new Error(`Not a decimal: "${s}"`);
  const frac = m[3] ?? "";
  const digits = BigInt(m[2] + frac);
  return { value: m[1] === "-" ? -digits : digits, scale: frac.length };
}

function rescale(x: Scaled, scale: number): bigint {
  return x.value * TEN ** BigInt(scale - x.scale);
}

function render(value: bigint, scale: number): string {
  const neg = value < ZERO;
  const abs = (neg ? -value : value).toString().padStart(scale + 1, "0");
  const int = scale ? abs.slice(0, -scale) : abs;
  const frac = scale ? `.${abs.slice(-scale)}` : "";
  return `${neg ? "-" : ""}${int}${frac}`;
}

/** a + b, keeping the larger number of decimal places ("1.50" + "2.125" = "3.625"). */
export function decAdd(a: string, b: string): string {
  const x = parse(a);
  const y = parse(b);
  const scale = Math.max(x.scale, y.scale);
  return render(rescale(x, scale) + rescale(y, scale), scale);
}

/** a − b. */
export function decSub(a: string, b: string): string {
  const y = parse(b);
  return decAdd(a, render(-y.value, y.scale));
}

/** Sum of decimal strings; "0" for none. */
export function decSum(values: readonly string[]): string {
  return values.reduce((acc, v) => decAdd(acc, v), "0");
}

/** −1, 0 or 1. */
export function decCmp(a: string, b: string): number {
  const x = parse(a);
  const y = parse(b);
  const scale = Math.max(x.scale, y.scale);
  const d = rescale(x, scale) - rescale(y, scale);
  return d === ZERO ? 0 : d < ZERO ? -1 : 1;
}

export function decIsZero(a: string): boolean {
  return parse(a).value === ZERO;
}

/** Multiply by an integer count (no rounding involved). */
export function decTimesInt(a: string, n: number): string {
  if (!Number.isInteger(n)) throw new Error("decTimesInt takes an integer");
  const x = parse(a);
  return render(x.value * BigInt(n), x.scale);
}

/**
 * Round half away from zero to `places` decimals ("2.345" → "2.35", "-2.345" → "-2.35").
 * Used for display buckets only; stored amounts keep the API's precision.
 */
export function decRound(a: string, places: number): string {
  const x = parse(a);
  if (x.scale <= places) return render(rescale(x, places), places);
  const drop = TEN ** BigInt(x.scale - places);
  const neg = x.value < ZERO;
  const abs = neg ? -x.value : x.value;
  let q = abs / drop;
  if ((abs % drop) * TWO >= drop) q += ONE;
  return render(neg ? -q : q, places);
}

/** Drop trailing zeros after the point ("12.5000" → "12.5", "3.000" → "3"). */
export function decNormalize(a: string): string {
  const s = render(parse(a).value, parse(a).scale);
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}
