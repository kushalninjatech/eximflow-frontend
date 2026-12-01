import type { Money } from "@/lib/api/core/types";

/**
 * Exact decimal arithmetic for money and quantities (CLAUDE.md rule 3: never floats).
 * Values are held as BigInt in units of 10^-SCALE, so "98258.00" → 982580000n at scale 4.
 */
const SCALE = 4;
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TEN = BigInt(10);
const FACTOR = TEN ** BigInt(SCALE);

const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?$/;

/** Parse a decimal string ("1,075.5" is not accepted — no grouping) into scaled units. Extra digits round half-up. */
export function toUnits(value: string): bigint {
  const m = DECIMAL.exec(value.trim());
  if (!m) throw new Error(`Not a decimal: "${value}"`);
  const [, sign, int, frac = ""] = m;
  const kept = frac.slice(0, SCALE).padEnd(SCALE, "0");
  let units = BigInt(int) * FACTOR + BigInt(kept);
  if (frac.length > SCALE && Number(frac[SCALE]) >= 5) units += ONE;
  return sign === "-" ? -units : units;
}

/** Scaled units back to a decimal string with `decimals` places (half-up). */
export function fromUnits(units: bigint, decimals = 2): string {
  const rounded = roundUnits(units, decimals);
  const neg = rounded < ZERO;
  const abs = neg ? -rounded : rounded;
  const int = abs / FACTOR;
  const frac = (abs % FACTOR).toString().padStart(SCALE, "0").slice(0, decimals);
  return `${neg ? "-" : ""}${int.toString()}${decimals > 0 ? `.${frac}` : ""}`;
}

/** Round scaled units to `decimals` places, half away from zero. */
function roundUnits(units: bigint, decimals: number): bigint {
  if (decimals >= SCALE) return units;
  const step = TEN ** BigInt(SCALE - decimals);
  const neg = units < ZERO;
  const abs = neg ? -units : units;
  const r = ((abs + step / BigInt(2)) / step) * step;
  return neg ? -r : r;
}

/** Exact product of two decimal strings, rounded to `decimals` places. 19000 × 2.98 → "56620.00". */
export function multiply(a: string, b: string, decimals = 2): string {
  const product = toUnits(a) * toUnits(b); // scale 2×SCALE
  const half = FACTOR / BigInt(2);
  const neg = product < ZERO;
  const abs = neg ? -product : product;
  const units = (abs + half) / FACTOR;
  return fromUnits(neg ? -units : units, decimals);
}

/** Exact sum of decimal strings. */
export function add(values: string[], decimals = 2): string {
  return fromUnits(values.reduce((acc, v) => acc + toUnits(v), ZERO), decimals);
}

/** Compare two decimal strings: -1, 0, 1. */
export function compare(a: string, b: string): -1 | 0 | 1 {
  const d = toUnits(a) - toUnits(b);
  return d < ZERO ? -1 : d > ZERO ? 1 : 0;
}

/**
 * Sum Money values per currency, exactly. Returns one Money per currency in first-seen order,
 * so a group mixing USD and EUR reads "$236K + €12K" instead of a wrong single total.
 */
export function sumMoneyByCurrency(values: Money[]): Money[] {
  const totals = new Map<string, bigint>();
  for (const m of values) totals.set(m.currency, (totals.get(m.currency) ?? ZERO) + toUnits(m.amount));
  return [...totals].map(([currency, units]) => ({ amount: fromUnits(units, 2), currency }));
}

/** Sum Money values that must share one currency. Throws on a mix: adding USD to EUR is a bug. */
export function sumMoney(values: Money[], currency: string): Money {
  for (const m of values) {
    if (m.currency !== currency) throw new Error(`Cannot add ${m.currency} to ${currency}`);
  }
  return { amount: add(values.map((m) => m.amount)), currency };
}
