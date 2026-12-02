/**
 * Exact decimal arithmetic on strings ("12450.50") for the document check's numeric comparisons and totals.
 * BigInt with a shared scale: no float ever touches an amount, a weight or a quantity.
 */

export interface Dec {
  int: bigint;
  scale: number;
}

// BigInt() instead of literals: the project targets ES2017.
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TEN = BigInt(10);
const HUNDRED = BigInt(100);

const DEC_RE = /^\s*([+-])?(\d+)?(?:\.(\d+))?\s*$/;

/** Parse "1,234.50" / "-0.5" / "18.400"; thousands separators (",", "_", spaces) are ignored. Null if not a number. */
export function parseDecimal(s: string | number | null | undefined): Dec | null {
  if (s === null || s === undefined) return null;
  const str = typeof s === "number" ? (Number.isFinite(s) ? String(s) : "") : s.replace(/[,_\s ]/g, "");
  const m = DEC_RE.exec(str);
  if (!m || (m[2] === undefined && m[3] === undefined)) return null;
  const frac = m[3] ?? "";
  const int = BigInt(`${m[2] ?? "0"}${frac}`) * (m[1] === "-" ? -ONE : ONE);
  return { int, scale: frac.length };
}

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale);
  return [a.int * TEN ** BigInt(scale - a.scale), b.int * TEN ** BigInt(scale - b.scale), scale];
}

export function toString(d: Dec): string {
  const neg = d.int < ZERO;
  const digits = (neg ? -d.int : d.int).toString().padStart(d.scale + 1, "0");
  const whole = d.scale ? digits.slice(0, -d.scale) : digits;
  const frac = d.scale ? `.${digits.slice(-d.scale)}` : "";
  return `${neg && d.int !== ZERO ? "-" : ""}${whole}${frac}`;
}

export function add(a: Dec, b: Dec): Dec {
  const [x, y, scale] = align(a, b);
  return { int: x + y, scale };
}

export function sub(a: Dec, b: Dec): Dec {
  const [x, y, scale] = align(a, b);
  return { int: x - y, scale };
}

export function compare(a: Dec, b: Dec): -1 | 0 | 1 {
  const [x, y] = align(a, b);
  return x < y ? -1 : x > y ? 1 : 0;
}

export function abs(a: Dec): Dec {
  return a.int < ZERO ? { int: -a.int, scale: a.scale } : a;
}

/** Sum decimal strings exactly; non-numbers are skipped. */
export function sumDecimals(values: readonly (string | null | undefined)[]): string {
  let acc: Dec = { int: ZERO, scale: 0 };
  for (const v of values) {
    const d = parseDecimal(v);
    if (d) acc = add(acc, d);
  }
  return toString(acc);
}

/** Equal as numbers ("18.40" == "18.4"). */
export function decimalEquals(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = parseDecimal(a);
  const y = parseDecimal(b);
  return !!x && !!y && compare(x, y) === 0;
}

/**
 * |subject − reference| ≤ reference × pct / 100, exactly. `pct` is a decimal string ("0.5" = half a percent).
 * A zero reference only accepts zero.
 */
export function withinTolerance(reference: string, subject: string, pct: string): boolean {
  const r = parseDecimal(reference);
  const s = parseDecimal(subject);
  const p = parseDecimal(pct);
  if (!r || !s || !p) return false;
  const diff = abs(sub(s, r));
  // diff * 100 <= |r| * p   (scale both sides to a common scale)
  const left: Dec = { int: diff.int * HUNDRED, scale: diff.scale };
  const right: Dec = { int: abs(r).int * p.int, scale: r.scale + p.scale };
  return compare(left, right) <= 0;
}

/** Signed difference "subject − reference" as a string, or null if either isn't a number. */
export function difference(reference: string | null | undefined, subject: string | null | undefined): string | null {
  const r = parseDecimal(reference);
  const s = parseDecimal(subject);
  return r && s ? toString(sub(s, r)) : null;
}
