/**
 * Exact decimal arithmetic for money, quantities and totals (CLAUDE.md rule 3: never float maths for display).
 * A decimal is a BigInt of minor units plus a scale: "1234.50" → { units: 123450n, scale: 2 }.
 *
 *   sumDecimals(["12.10", "0.20"])          → "12.30"
 *   mulDecimals("18.400", "1450.00", 2)     → "26680.00"
 *   parseDecimalInput("(1,234.5)")          → "-1234.5"
 */

// BigInt literals need ES2020; the project targets ES2017, so constants are built once.
const N0 = BigInt(0);
const N1 = BigInt(1);
const N2 = BigInt(2);
const N10 = BigInt(10);

export interface Dec {
  units: bigint;
  scale: number;
}

const NUMBER_RE = /^[-+]?(\d+(\.\d*)?|\.\d+)$/;

/** Parse a canonical decimal string ("-12.50"). Returns null for anything else. */
export function toDec(value: string | number | null | undefined): Dec | null {
  if (value === null || value === undefined) return null;
  const s = typeof value === "number" ? (Number.isFinite(value) ? numberToString(value) : "") : value.trim();
  if (!s || !NUMBER_RE.test(s)) return null;
  const neg = s.startsWith("-");
  const body = s.replace(/^[-+]/, "");
  const [int = "0", frac = ""] = body.split(".");
  const units = BigInt((int || "0") + frac) * (neg ? -N1 : N1);
  return { units, scale: frac.length };
}

function numberToString(n: number): string {
  // Avoid exponent notation for small/large numbers.
  const s = String(n);
  if (!/e/i.test(s)) return s;
  return n.toFixed(20).replace(/0+$/, "").replace(/\.$/, "");
}

function pow10(n: number): bigint {
  return N10 ** BigInt(n);
}

function rescale(d: Dec, scale: number): Dec {
  if (scale === d.scale) return d;
  if (scale > d.scale) return { units: d.units * pow10(scale - d.scale), scale };
  return roundDec(d, scale);
}

/** Round half away from zero (commercial rounding) to `scale` places. */
export function roundDec(d: Dec, scale: number): Dec {
  if (scale >= d.scale) return rescale(d, scale);
  const div = pow10(d.scale - scale);
  const neg = d.units < N0;
  const abs = neg ? -d.units : d.units;
  let q = abs / div;
  const r = abs % div;
  if (r * N2 >= div) q += N1;
  return { units: neg ? -q : q, scale };
}

export function decToString(d: Dec, scale?: number): string {
  const x = scale === undefined ? d : rescale(d, scale);
  const neg = x.units < N0;
  const digits = (neg ? -x.units : x.units).toString().padStart(x.scale + 1, "0");
  const int = x.scale ? digits.slice(0, -x.scale) : digits;
  const frac = x.scale ? digits.slice(-x.scale) : "";
  return `${neg && x.units !== N0 ? "-" : ""}${int}${frac ? "." + frac : ""}`;
}

function align(a: Dec, b: Dec): [Dec, Dec, number] {
  const scale = Math.max(a.scale, b.scale);
  return [rescale(a, scale), rescale(b, scale), scale];
}

export function addDec(a: Dec, b: Dec): Dec {
  const [x, y, scale] = align(a, b);
  return { units: x.units + y.units, scale };
}

export function subDec(a: Dec, b: Dec): Dec {
  const [x, y, scale] = align(a, b);
  return { units: x.units - y.units, scale };
}

export function mulDec(a: Dec, b: Dec): Dec {
  return { units: a.units * b.units, scale: a.scale + b.scale };
}

/** a / b rounded to `scale` places (half away from zero). Null when dividing by zero. */
export function divDec(a: Dec, b: Dec, scale: number): Dec | null {
  if (b.units === N0) return null;
  // a.units/10^as ÷ b.units/10^bs = a.units·10^(bs+scale+1) / (b.units·10^as) at scale+1, then round.
  const num = a.units * pow10(b.scale + scale + 1);
  const den = b.units * pow10(a.scale);
  return roundDec({ units: num / den, scale: scale + 1 }, scale);
}

export function cmpDec(a: Dec, b: Dec): -1 | 0 | 1 {
  const [x, y] = align(a, b);
  return x.units === y.units ? 0 : x.units < y.units ? -1 : 1;
}

export const ZERO: Dec = { units: N0, scale: 0 };

// ---------- string helpers (what screens use) ----------

/** Sum decimal strings exactly; blanks and invalid values are skipped. Result keeps the largest scale (or `scale`). */
export function sumDecimals(values: readonly (string | null | undefined)[], scale?: number): string {
  let total = ZERO;
  for (const v of values) {
    const d = toDec(v ?? null);
    if (d) total = addDec(total, d);
  }
  return decToString(total, scale);
}

export function addDecimals(a: string, b: string, scale?: number): string {
  return decToString(addDec(toDec(a) ?? ZERO, toDec(b) ?? ZERO), scale);
}

/** a × b, rounded to `scale` (default: exact). Null if either side isn't a number. */
export function mulDecimals(a: string | null | undefined, b: string | null | undefined, scale?: number): string | null {
  const x = toDec(a ?? null);
  const y = toDec(b ?? null);
  if (!x || !y) return null;
  return decToString(mulDec(x, y), scale);
}

export function compareDecimals(a: string, b: string): number {
  const x = toDec(a);
  const y = toDec(b);
  if (!x || !y) return x ? 1 : y ? -1 : 0;
  return cmpDec(x, y);
}

export function isDecimal(value: string): boolean {
  return toDec(value) !== null;
}

/** Decimal places a currency uses (ISO 4217 minor units): USD 2, JPY 0, KWD 3. */
export function minorUnits(currency: string): number {
  try {
    return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/**
 * Normalise what a person typed or pasted into a canonical decimal string, or null if it isn't a number.
 * Accepts grouping ("1,234.50", "1 234,50", "1.234,50"), currency symbols/codes, "(12.50)" for negatives and
 * a trailing minus ("12.50-", Excel exports).
 */
export function parseDecimalInput(raw: string, opts: { decimalSeparator?: "." | "," } = {}): string | null {
  let s = raw.trim();
  if (!s) return null;
  let neg = false;
  if (/^\(.*\)$/.test(s)) {
    neg = true;
    s = s.slice(1, -1);
  }
  if (/-$/.test(s)) {
    neg = !neg;
    s = s.slice(0, -1);
  }
  s = s.replace(/[A-Za-z$€£¥₹₩₽₺₦₫฿\s  ']/g, "");
  if (s.startsWith("-") || s.startsWith("−")) {
    neg = !neg;
    s = s.slice(1);
  }
  if (!s) return null;
  const sep = opts.decimalSeparator ?? guessDecimalSeparator(s);
  if (sep === ",") s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!NUMBER_RE.test(s)) return null;
  const d = toDec(s);
  if (!d) return null;
  return decToString({ units: neg ? -d.units : d.units, scale: d.scale });
}

function guessDecimalSeparator(s: string): "." | "," {
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  if (lastDot >= 0 && lastComma >= 0) return lastComma > lastDot ? "," : ".";
  if (lastComma >= 0) {
    // "1,234" is grouping; "12,5" or "1234,56" is a decimal comma.
    const after = s.length - lastComma - 1;
    const groups = s.split(",");
    const looksGrouped = after === 3 && groups.slice(1).every((g) => g.length === 3) && groups.length > 1;
    return looksGrouped ? "." : ",";
  }
  return ".";
}

/**
 * Format a decimal string with grouping in a locale, without going through a float.
 * `formatDecimal("1234567.5", { scale: 2 })` → "1,234,567.50".
 */
export function formatDecimal(value: string, opts: { scale?: number; locale?: string; minScale?: number; maxScale?: number } = {}): string {
  const d = toDec(value);
  if (!d) return value;
  const fixed = opts.scale !== undefined ? decToString(d, opts.scale) : decToString(d);
  const [rawInt, frac = ""] = fixed.replace("-", "").split(".");
  const neg = fixed.startsWith("-");
  const fmt = new Intl.NumberFormat(opts.locale ?? "en-US", { useGrouping: true, maximumFractionDigits: 0 });
  const parts = fmt.formatToParts(1000.5);
  const group = parts.find((p) => p.type === "group")?.value ?? ",";
  const decimal = new Intl.NumberFormat(opts.locale ?? "en-US").formatToParts(1.5).find((p) => p.type === "decimal")?.value ?? ".";
  const indian = (opts.locale ?? "").endsWith("-IN");
  const int = groupDigits(rawInt, group, indian);
  let f = frac;
  if (opts.minScale !== undefined) f = f.padEnd(opts.minScale, "0");
  if (opts.maxScale !== undefined && f.length > opts.maxScale) f = decToString(roundDec(toDec("0." + f)!, opts.maxScale)).split(".")[1] ?? "";
  return `${neg ? "−" : ""}${int}${f ? decimal + f : ""}`;
}

function groupDigits(int: string, sep: string, indian: boolean): string {
  if (int.length <= 3) return int;
  if (!indian) return int.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  const last3 = int.slice(-3);
  const rest = int.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, sep);
  return `${rest}${sep}${last3}`;
}

/** Exact money for display: "12,450.00 USD" (amount in tabular figures, code after it). */
export function formatMoneyExact(amount: string, currency: string, locale = "en-US"): string {
  return `${formatDecimal(amount, { scale: minorUnits(currency), locale })} ${currency}`;
}
