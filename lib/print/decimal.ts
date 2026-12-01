/**
 * Exact decimal arithmetic for printed documents. Amounts arrive as decimal strings (CLAUDE.md rule 3) and must
 * print to the cent (or fils, or yen) without float drift: every value here is a scaled BigInt.
 *
 *   mul("1234.5", "18.400")          → "22714.80000"
 *   sum(["0.10", "0.20"])            → "0.30"
 *   round("2.345", 2)                → "2.35"   (half away from zero, the commercial rule)
 *   formatDecimal("1234567.5", 2, "de-DE") → "1.234.567,50"
 */

export interface Scaled {
  /** The value times 10^scale. */
  units: bigint;
  scale: number;
}

const DECIMAL_RE = /^([+-])?(\d*)(?:\.(\d*))?$/;

export function parseDecimal(input: string | number): Scaled {
  const s = String(input).trim().replace(/[\s_,]/g, "");
  const m = DECIMAL_RE.exec(s);
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) throw new Error(`Not a decimal: "${input}"`);
  const frac = m[3] ?? "";
  const units = BigInt((m[2] || "0") + frac);
  return { units: m[1] === "-" ? -units : units, scale: frac.length };
}

function pow10(n: number): bigint {
  return BigInt(10) ** BigInt(n);
}

function rescale(v: Scaled, scale: number): bigint {
  if (scale < v.scale) throw new Error("rescale down needs rounding");
  return v.units * pow10(scale - v.scale);
}

export function toDecimalString(v: Scaled): string {
  const neg = v.units < BigInt(0);
  const abs = (neg ? -v.units : v.units).toString().padStart(v.scale + 1, "0");
  const int = v.scale ? abs.slice(0, abs.length - v.scale) : abs;
  const frac = v.scale ? abs.slice(abs.length - v.scale) : "";
  const body = frac ? `${int}.${frac}` : int;
  return neg && v.units !== BigInt(0) ? `-${body}` : body;
}

export function add(a: string, b: string): string {
  const x = parseDecimal(a);
  const y = parseDecimal(b);
  const scale = Math.max(x.scale, y.scale);
  return toDecimalString({ units: rescale(x, scale) + rescale(y, scale), scale });
}

export function sub(a: string, b: string): string {
  return add(a, negate(b));
}

export function negate(a: string): string {
  const x = parseDecimal(a);
  return toDecimalString({ units: -x.units, scale: x.scale });
}

export function sum(values: readonly string[]): string {
  return values.reduce((acc, v) => add(acc, v), "0");
}

/** Exact product; the scale is the sum of both scales (round afterwards for display). */
export function mul(a: string, b: string): string {
  const x = parseDecimal(a);
  const y = parseDecimal(b);
  return toDecimalString({ units: x.units * y.units, scale: x.scale + y.scale });
}

/** `a / b` rounded half away from zero to `digits` places (percentages, unit conversions). */
export function div(a: string, b: string, digits: number): string {
  const x = parseDecimal(a);
  const y = parseDecimal(b);
  if (y.units === BigInt(0)) throw new Error("Division by zero");
  // a/b = (xu / 10^xs) / (yu / 10^ys); scale numerator so the quotient has digits+1 places, then round.
  const extra = digits + 1;
  const num = x.units * pow10(y.scale + extra);
  const den = y.units * pow10(x.scale);
  const q = num / den;
  return round(toDecimalString({ units: q, scale: extra }), digits);
}

/** Half away from zero to `digits` places; pads with zeros when the input has fewer places. */
export function round(a: string, digits: number): string {
  const x = parseDecimal(a);
  if (x.scale <= digits) return toDecimalString({ units: rescale(x, digits), scale: digits });
  const drop = pow10(x.scale - digits);
  const neg = x.units < BigInt(0);
  const abs = neg ? -x.units : x.units;
  let q = abs / drop;
  if ((abs % drop) * BigInt(2) >= drop) q += BigInt(1);
  return toDecimalString({ units: neg ? -q : q, scale: digits });
}

export function compare(a: string, b: string): -1 | 0 | 1 {
  const d = parseDecimal(sub(a, b)).units;
  return d < BigInt(0) ? -1 : d > BigInt(0) ? 1 : 0;
}

export function isZero(a: string): boolean {
  return parseDecimal(a).units === BigInt(0);
}

/** ISO 4217 minor units. Everything not listed has 2. */
const MINOR_UNITS: Record<string, number> = {
  BHD: 3, IQD: 3, JOD: 3, KWD: 3, LYD: 3, OMR: 3, TND: 3,
  BIF: 0, CLP: 0, DJF: 0, GNF: 0, ISK: 0, JPY: 0, KMF: 0, KRW: 0, PYG: 0, RWF: 0, UGX: 0, UYI: 0, VND: 0, VUV: 0,
  XAF: 0, XOF: 0, XPF: 0,
};

export function minorUnits(currency: string): number {
  return MINOR_UNITS[currency.toUpperCase()] ?? 2;
}

/** Split an amount into its major and minor parts, rounded to the currency's minor units. */
export function splitMoney(amount: string, currency: string): { negative: boolean; major: bigint; minor: bigint; digits: number } {
  const digits = minorUnits(currency);
  const r = parseDecimal(round(amount, digits));
  const negative = r.units < BigInt(0);
  const abs = negative ? -r.units : r.units;
  const base = pow10(digits);
  return { negative, major: abs / base, minor: abs % base, digits };
}

interface Separators {
  decimal: string;
}

const sepCache = new Map<string, Separators>();

function separators(locale: string): Separators {
  let s = sepCache.get(locale);
  if (!s) {
    const parts = new Intl.NumberFormat(locale).formatToParts(1.5);
    s = { decimal: parts.find((p) => p.type === "decimal")?.value ?? "." };
    sepCache.set(locale, s);
  }
  return s;
}

/**
 * Locale-formatted exact decimal: the integer part is grouped by `Intl` (BigInt input, so no float on the way) and
 * the fraction is the string's own digits after rounding. Negative values use a true minus sign.
 */
export function formatDecimal(amount: string, digits: number, locale: string, opts: { parens?: boolean } = {}): string {
  const r = parseDecimal(round(amount, digits));
  const neg = r.units < BigInt(0);
  const abs = neg ? -r.units : r.units;
  const base = pow10(digits);
  const int = new Intl.NumberFormat(locale, { useGrouping: true }).format(abs / base);
  const frac = digits ? separators(locale).decimal + (abs % base).toString().padStart(digits, "0") : "";
  const body = int + frac;
  if (!neg) return body;
  return opts.parens ? `(${body})` : `−${body}`;
}

/** Amount formatted with the currency's ISO minor units, e.g. `formatAmount("1234.5", "KWD", "en-US")` → "1,234.500". */
export function formatAmount(amount: string, currency: string, locale: string): string {
  return formatDecimal(amount, minorUnits(currency), locale);
}

/** Line amount = quantity × unit price, rounded to the currency's minor units (per line, before summing). */
export function lineAmount(quantity: string, unitPrice: string, currency: string): string {
  return round(mul(quantity, unitPrice), minorUnits(currency));
}

/** `rate` percent of `base`, rounded to the currency's minor units. */
export function percentOf(base: string, rate: string, currency: string): string {
  return round(mul(base, div(rate, "100", 6)), minorUnits(currency));
}
