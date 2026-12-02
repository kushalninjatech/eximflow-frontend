/**
 * Exact decimal arithmetic for the risk, claims and portal domains (money, rates, percentages). Never floats:
 * values are BigInt in units of 10^-SCALE, so "98258.00" → 9825800000000n at scale 8 (enough for premium rates
 * like "0.0375" % and FX rates like "83.3312").
 *
 *   add(["10.10", "0.20"])           → "10.30"
 *   mul("19000", "2.98")              → "56620.00"
 *   div("100", "3", 4)                → "33.3333"
 *   pctOf("125000", "0.35")           → "437.50"      (0.35 % of 125 000)
 *   sumMoney([usd(10), usd(2.5)], "USD") → { amount: "12.50", currency: "USD" }
 */
import type { Money } from "@/lib/api/core/types";
import { currencyMinorUnits } from "@/lib/format";

export const SCALE = 8;
const ZERO = BigInt(0);
const ONE = BigInt(1);
const TWO = BigInt(2);
const TEN = BigInt(10);
const FACTOR = TEN ** BigInt(SCALE);
const HUNDRED = BigInt(100) * FACTOR;

const DECIMAL = /^([+-])?(\d+)(?:\.(\d*))?$/;

/** Whether `value` is a plain decimal string ("12", "-0.5", "1000.25"; no grouping, no exponent). */
export function isDecimal(value: unknown): value is string {
  return typeof value === "string" && DECIMAL.test(value.trim());
}

/** Decimal string → scaled units. Digits beyond SCALE round half away from zero. Throws on anything else. */
export function toUnits(value: string): bigint {
  const m = DECIMAL.exec(String(value).trim());
  if (!m) throw new Error(`Not a decimal: "${value}"`);
  const [, sign, int, frac = ""] = m;
  const kept = frac.slice(0, SCALE).padEnd(SCALE, "0");
  let units = BigInt(int) * FACTOR + BigInt(kept);
  if (frac.length > SCALE && Number(frac[SCALE]) >= 5) units += ONE;
  return sign === "-" ? -units : units;
}

function roundUnits(units: bigint, decimals: number): bigint {
  if (decimals >= SCALE) return units;
  const step = TEN ** BigInt(SCALE - decimals);
  const neg = units < ZERO;
  const abs = neg ? -units : units;
  const r = ((abs + step / TWO) / step) * step;
  return neg ? -r : r;
}

/** Scaled units → decimal string with exactly `decimals` places (half away from zero). */
export function fromUnits(units: bigint, decimals = 2): string {
  const rounded = roundUnits(units, decimals);
  const neg = rounded < ZERO;
  const abs = neg ? -rounded : rounded;
  const int = abs / FACTOR;
  const frac = (abs % FACTOR).toString().padStart(SCALE, "0").slice(0, Math.max(0, decimals));
  return `${neg ? "-" : ""}${int.toString()}${decimals > 0 ? `.${frac}` : ""}`;
}

/** Divide scaled units, rounding half away from zero. */
function divUnits(n: bigint, d: bigint): bigint {
  if (d === ZERO) throw new Error("Division by zero");
  const neg = n < ZERO !== d < ZERO;
  const an = n < ZERO ? -n : n;
  const ad = d < ZERO ? -d : d;
  const q = (an + ad / TWO) / ad;
  return neg ? -q : q;
}

export function add(values: readonly string[], decimals = 2): string {
  return fromUnits(values.reduce((acc, v) => acc + toUnits(v), ZERO), decimals);
}

export function sub(a: string, b: string, decimals = 2): string {
  return fromUnits(toUnits(a) - toUnits(b), decimals);
}

/** a × b, rounded to `decimals`. */
export function mul(a: string, b: string, decimals = 2): string {
  return fromUnits(divUnits(toUnits(a) * toUnits(b), FACTOR), decimals);
}

/** a ÷ b, rounded to `decimals`. Throws on b = 0. */
export function div(a: string, b: string, decimals = 2): string {
  return fromUnits(divUnits(toUnits(a) * FACTOR, toUnits(b)), decimals);
}

/** `pct` percent of `a`: pctOf("1000", "12.5") → "125.00". */
export function pctOf(a: string, pct: string, decimals = 2): string {
  return fromUnits(divUnits(toUnits(a) * toUnits(pct), HUNDRED), decimals);
}

/** a × (1 + pct/100): withUplift("100000", "10") → "110000.00". */
export function withUplift(a: string, pct: string, decimals = 2): string {
  const factor = HUNDRED + toUnits(pct);
  return fromUnits(divUnits(toUnits(a) * factor, HUNDRED), decimals);
}

/** What share of `whole` `part` is, in percent: ratioPct("25", "200") → "12.50". Null when whole is 0. */
export function ratioPct(part: string, whole: string, decimals = 2): string | null {
  const w = toUnits(whole);
  if (w === ZERO) return null;
  return fromUnits(divUnits(toUnits(part) * HUNDRED, w), decimals);
}

export function compare(a: string, b: string): -1 | 0 | 1 {
  const d = toUnits(a) - toUnits(b);
  return d < ZERO ? -1 : d > ZERO ? 1 : 0;
}

export const isZero = (a: string) => toUnits(a) === ZERO;
export const isPositive = (a: string) => toUnits(a) > ZERO;
export const isNegative = (a: string) => toUnits(a) < ZERO;

export function min(a: string, b: string): string {
  return compare(a, b) <= 0 ? a : b;
}

export function max(a: string, b: string): string {
  return compare(a, b) >= 0 ? a : b;
}

/** Normalise to `decimals` places ("12" → "12.00"). */
export function fixed(a: string, decimals = 2): string {
  return fromUnits(toUnits(a), decimals);
}

/* ---------------- money ---------------- */

/** Minor units for a currency (USD 2, JPY 0, KWD 3). */
export function minorUnits(currency: string): number {
  return currencyMinorUnits(currency);
}

/** Money rounded to its currency's minor units. */
export function money(amount: string, currency: string): Money {
  return { amount: fixed(amount, minorUnits(currency)), currency };
}

export function zero(currency: string): Money {
  return money("0", currency);
}

function same(a: Money, b: Money): void {
  if (a.currency !== b.currency) throw new Error(`Cannot combine ${a.currency} with ${b.currency}`);
}

export function addMoney(a: Money, b: Money): Money {
  same(a, b);
  return money(add([a.amount, b.amount], SCALE), a.currency);
}

export function subMoney(a: Money, b: Money): Money {
  same(a, b);
  return money(sub(a.amount, b.amount, SCALE), a.currency);
}

export function compareMoney(a: Money, b: Money): -1 | 0 | 1 {
  same(a, b);
  return compare(a.amount, b.amount);
}

export function minMoney(a: Money, b: Money): Money {
  return compareMoney(a, b) <= 0 ? a : b;
}

/** Sum amounts that must share `currency`. Adding USD to EUR is a bug and throws. */
export function sumMoney(values: readonly Money[], currency: string): Money {
  for (const m of values) if (m.currency !== currency) throw new Error(`Cannot add ${m.currency} to ${currency}`);
  return money(add(values.map((m) => m.amount), SCALE), currency);
}

/** Sum per currency in first-seen order ("$236K + €12K" rather than a wrong single total). */
export function sumByCurrency(values: readonly Money[]): Money[] {
  const totals = new Map<string, bigint>();
  for (const m of values) totals.set(m.currency, (totals.get(m.currency) ?? ZERO) + toUnits(m.amount));
  return [...totals].map(([currency, units]) => money(fromUnits(units, SCALE), currency));
}

/** Convert with a rate quoted as "1 `from` = rate `to`". */
export function convert(m: Money, rate: string, to: string): Money {
  return money(mul(m.amount, rate, SCALE), to);
}
