/**
 * Exact decimal arithmetic for party money (credit limits, exposure, receivables). Values are decimal strings
 * held as BigInt in units of 10^-SCALE; nothing goes through a float (CLAUDE.md rule 3).
 */
import type { Money } from "@/lib/api/core/types";

const SCALE = 6;
const TEN = BigInt(10);
const ZERO = BigInt(0);
const FACTOR = TEN ** BigInt(SCALE);
const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?$/;

/** ISO 4217 minor units that differ from 2. */
const MINOR_UNITS: Record<string, number> = {
  BHD: 3, IQD: 3, JOD: 3, KWD: 3, LYD: 3, OMR: 3, TND: 3,
  BIF: 0, CLP: 0, DJF: 0, GNF: 0, ISK: 0, JPY: 0, KMF: 0, KRW: 0, PYG: 0, RWF: 0, UGX: 0, VND: 0, VUV: 0, XAF: 0, XOF: 0, XPF: 0,
};

/** Decimal places a currency is written with (ISO 4217): JPY 0, KWD 3, most 2. */
export function minorUnits(currency: string): number {
  return MINOR_UNITS[currency.toUpperCase()] ?? 2;
}

export function isDecimal(value: unknown): value is string {
  return typeof value === "string" && DECIMAL.test(value.trim());
}

/** "1234.5" → scaled units. Throws on anything that isn't a plain decimal (no grouping, no exponent). */
export function toUnits(value: string | number): bigint {
  const text = typeof value === "number" ? String(value) : value.trim();
  const m = DECIMAL.exec(text);
  if (!m) throw new Error(`Not a decimal: "${text}"`);
  const [, sign, int, frac = ""] = m;
  let units = BigInt(int) * FACTOR + BigInt(frac.slice(0, SCALE).padEnd(SCALE, "0"));
  if (frac.length > SCALE && Number(frac[SCALE]) >= 5) units += BigInt(1);
  return sign === "-" ? -units : units;
}

function round(units: bigint, decimals: number): bigint {
  if (decimals >= SCALE) return units;
  const step = TEN ** BigInt(SCALE - decimals);
  const neg = units < ZERO;
  const abs = neg ? -units : units;
  const r = ((abs + step / BigInt(2)) / step) * step;
  return neg ? -r : r;
}

/** Scaled units → decimal string with exactly `decimals` places (half away from zero). */
export function fromUnits(units: bigint, decimals = 2): string {
  const r = round(units, decimals);
  const neg = r < ZERO;
  const abs = neg ? -r : r;
  const int = abs / FACTOR;
  const frac = (abs % FACTOR).toString().padStart(SCALE, "0").slice(0, decimals);
  const body = decimals > 0 ? `${int}.${frac}` : `${int}`;
  return neg && r !== ZERO ? `-${body}` : body;
}

export function addDecimals(values: readonly string[], decimals = 2): string {
  return fromUnits(values.reduce((acc, v) => acc + toUnits(v), ZERO), decimals);
}

export function subtractDecimal(a: string, b: string, decimals = 2): string {
  return fromUnits(toUnits(a) - toUnits(b), decimals);
}

export function compareDecimal(a: string, b: string): -1 | 0 | 1 {
  const d = toUnits(a) - toUnits(b);
  return d === ZERO ? 0 : d > ZERO ? 1 : -1;
}

export function isPositive(value: string): boolean {
  return isDecimal(value) && toUnits(value) > ZERO;
}

/** a / b × 100 with `decimals` places; null when b is zero. */
export function percentOf(a: string, b: string, decimals = 2): string | null {
  const den = toUnits(b);
  if (den === ZERO) return null;
  // (a/b)*100 at SCALE precision: a*100*FACTOR/b keeps SCALE fractional digits.
  const scaled = (toUnits(a) * BigInt(100) * FACTOR * BigInt(10)) / den; // one guard digit
  const units = scaled >= ZERO ? (scaled + BigInt(5)) / BigInt(10) : (scaled - BigInt(5)) / BigInt(10);
  return fromUnits(units, decimals);
}

/** Normalise a decimal to the currency's minor units: ("1200", "JPY") → "1200", ("1200.5", "USD") → "1200.50". */
export function toCurrencyAmount(value: string | number, currency: string): string {
  return fromUnits(toUnits(value), minorUnits(currency));
}

export function money(amount: string, currency: string): Money {
  return { amount: toCurrencyAmount(amount, currency), currency };
}

/** Sum Money in one currency; amounts in other currencies are ignored (convert them first). */
export function sumMoney(items: readonly Money[], currency: string): Money {
  return money(addDecimals(items.filter((m) => m.currency === currency).map((m) => m.amount), SCALE), currency);
}
