/**
 * Exact decimal strings for money and quantities: no floats between the API and the screen.
 * Values are canonical strings ("-1234.5", "0.125"); BigInt does the arithmetic.
 */

const CANON = /^-?\d+(\.\d+)?$/;

export function isDecimal(s: string): boolean {
  return CANON.test(s);
}

/** Separators the locale uses for numbers, e.g. de-DE → { group: ".", decimal: "," }. */
export function separators(locale: string): { group: string; decimal: string } {
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  return {
    group: parts.find((p) => p.type === "group")?.value ?? ",",
    decimal: parts.find((p) => p.type === "decimal")?.value ?? ".",
  };
}

/**
 * Typed text → canonical decimal, or `null` if it isn't a number. Accepts the locale's separators and the
 * plain "1234.56" form, spaces and NBSPs, a leading minus or parentheses for negatives.
 */
export function parseDecimal(text: string, locale = "en"): string | null {
  let s = text.trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (/^[-−]/.test(s)) {
    neg = !neg;
    s = s.slice(1);
  }
  s = s.replace(/[\s  ']/g, "");
  const { group, decimal } = separators(locale);
  if (decimal === ".") {
    s = s.replace(/,/g, "");
  } else if (s.includes(decimal)) {
    s = s.split(group).join("").replace(decimal, ".");
  } else if (group === "." && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ""); // "1.234.567" in a dot-grouping locale
  }
  // otherwise a lone "." is a decimal point (people paste "1234.56" everywhere)
  if (!/^\d*\.?\d*$/.test(s) || s === "" || s === ".") return null;
  if (s.startsWith(".")) s = `0${s}`;
  if (s.endsWith(".")) s = s.slice(0, -1);
  s = s.replace(/^0+(?=\d)/, "");
  return normalize(neg ? `-${s}` : s);
}

/** Drop trailing fraction zeros and "-0". */
export function normalize(s: string): string {
  let out = s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
  if (/^-0(\.0*)?$/.test(out)) out = "0";
  return out;
}

function split(s: string): { neg: boolean; int: string; frac: string } {
  const neg = s.startsWith("-");
  const [int, frac = ""] = (neg ? s.slice(1) : s).split(".");
  return { neg, int: int || "0", frac };
}

/** Digits after the point. */
export function scaleOf(s: string): number {
  return split(s).frac.length;
}

function toScaled(s: string, scale: number): bigint {
  const { neg, int, frac } = split(s);
  const v = BigInt(int + frac.padEnd(scale, "0").slice(0, scale));
  return neg ? -v : v;
}

function fromScaled(v: bigint, scale: number): string {
  const neg = v < BigInt(0);
  const digits = (neg ? -v : v).toString().padStart(scale + 1, "0");
  const int = digits.slice(0, digits.length - scale);
  const frac = scale ? digits.slice(-scale) : "";
  return normalize(`${neg ? "-" : ""}${int}${frac ? `.${frac}` : ""}`);
}

export function add(a: string, b: string): string {
  const s = Math.max(scaleOf(a), scaleOf(b));
  return fromScaled(toScaled(a, s) + toScaled(b, s), s);
}

export function sub(a: string, b: string): string {
  return add(a, negate(b));
}

export function negate(a: string): string {
  return normalize(a.startsWith("-") ? a.slice(1) : `-${a}`);
}

export function mul(a: string, b: string): string {
  const sa = scaleOf(a);
  const sb = scaleOf(b);
  return fromScaled(toScaled(a, sa) * toScaled(b, sb), sa + sb);
}

/** a / b rounded half-even to `scale` digits. */
export function div(a: string, b: string, scale = 6): string {
  const sb = scaleOf(b);
  const bv = toScaled(b, sb);
  if (bv === BigInt(0)) throw new RangeError("division by zero");
  // a * 10^(scale + sb + 1) / (b * 10^sb) keeps one guard digit
  const extra = scale + 1;
  const num = toScaled(a, scaleOf(a)) * BigInt(10) ** BigInt(extra + sb);
  const den = bv * BigInt(10) ** BigInt(scaleOf(a));
  const q = num / den;
  return round(fromScaled(q, extra), scale);
}

export function compare(a: string, b: string): -1 | 0 | 1 {
  const s = Math.max(scaleOf(a), scaleOf(b));
  const d = toScaled(a, s) - toScaled(b, s);
  return d < BigInt(0) ? -1 : d > BigInt(0) ? 1 : 0;
}

export function isNegative(a: string): boolean {
  return compare(a, "0") < 0;
}

/** Round half-even to `scale` digits (bankers' rounding, as ledgers do). */
export function round(a: string, scale: number): string {
  const { neg, int, frac } = split(a);
  if (frac.length <= scale) return normalize(a);
  const keep = BigInt(int + frac.slice(0, scale));
  const rest = frac.slice(scale);
  const half = "5".padEnd(rest.length, "0");
  let v = keep;
  if (rest > half || (rest === half && keep % BigInt(2) === BigInt(1))) v += BigInt(1);
  return fromScaled(neg ? -v : v, scale);
}

/** True if the value has more fraction digits than allowed (e.g. 3 decimals in USD). */
export function exceedsScale(a: string, scale: number): boolean {
  return scaleOf(normalize(a)) > scale;
}

/**
 * Exact, grouped display in a locale with exactly `minDigits`..`maxDigits` fraction digits. Never rounds silently:
 * if the value has more digits than `maxDigits` they are kept.
 */
export function formatDecimal(a: string, locale = "en", opts: { minDigits?: number; maxDigits?: number; grouping?: boolean } = {}): string {
  const { neg, int, frac } = split(normalize(a));
  const min = opts.minDigits ?? 0;
  const max = Math.max(opts.maxDigits ?? Math.max(min, frac.length), min);
  let f = frac.replace(/0+$/, "");
  if (f.length > max) f = frac; // keep extra digits rather than rounding silently
  f = f.padEnd(min, "0");
  const { group, decimal } = separators(locale);
  const intFmt = opts.grouping === false ? int : groupInt(int, group, locale);
  return `${neg ? "−" : ""}${intFmt}${f ? decimal + f : ""}`;
}

function groupInt(int: string, group: string, locale: string): string {
  // Use Intl on the integer part via BigInt to get locale grouping (e.g. Indian 12,34,567).
  try {
    return new Intl.NumberFormat(locale, { useGrouping: true, maximumFractionDigits: 0 }).format(BigInt(int));
  } catch {
    return int.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  }
}
