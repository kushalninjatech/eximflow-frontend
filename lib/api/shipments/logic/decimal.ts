/**
 * Exact decimal arithmetic on the API's decimal strings (NUMERIC on the backend), with BigInt underneath so no
 * value passes through a float. Money rounds once, half up, to its currency's minor unit (backend `round_money`).
 *
 *   dec.add("10.10", "0.205")          // "10.305"
 *   dec.mul("1250.00", "18")           // "22500.00"
 *   dec.round("10.005", 2)             // "10.01"
 *   roundMoney("1500.5", "JPY")        // "1501"
 */
import { currencyMinorUnits } from "@/lib/format";

interface Scaled {
  units: bigint;
  scale: number;
}

const DECIMAL = /^([+-])?(\d*)(?:\.(\d*))?$/;

/** A decimal string (or integer) as units × 10^-scale. Throws on anything that isn't a plain decimal. */
export function parse(value: string | number | bigint): Scaled {
  const s = typeof value === "string" ? value.trim() : String(value);
  const m = DECIMAL.exec(s);
  if (!m || (m[2] === "" && (m[3] ?? "") === "")) throw new Error(`Not a decimal: "${s}"`);
  const frac = m[3] ?? "";
  const units = BigInt((m[2] || "0") + frac) * (m[1] === "-" ? BigInt(-1) : BigInt(1));
  return { units, scale: frac.length };
}

/** Whether `value` is a plain decimal string ("12", "-0.50", ".5"). */
export function isDecimal(value: unknown): value is string {
  if (typeof value !== "string" && typeof value !== "number") return false;
  try {
    parse(value as string);
    return true;
  } catch {
    return false;
  }
}

const TEN = BigInt(10);
const pow10 = (n: number) => TEN ** BigInt(n);

function align(a: Scaled, b: Scaled): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale);
  return [a.units * pow10(scale - a.scale), b.units * pow10(scale - b.scale), scale];
}

function format({ units, scale }: Scaled): string {
  const neg = units < BigInt(0);
  const digits = (neg ? -units : units).toString().padStart(scale + 1, "0");
  const int = digits.slice(0, digits.length - scale);
  const frac = scale ? digits.slice(digits.length - scale) : "";
  const out = frac ? `${int}.${frac}` : int;
  return neg && /[1-9]/.test(out) ? `-${out}` : out;
}

type In = string | number | bigint;

export function add(a: In, b: In): string {
  const [x, y, scale] = align(parse(a), parse(b));
  return format({ units: x + y, scale });
}

export function sub(a: In, b: In): string {
  const [x, y, scale] = align(parse(a), parse(b));
  return format({ units: x - y, scale });
}

export function mul(a: In, b: In): string {
  const x = parse(a);
  const y = parse(b);
  return format({ units: x.units * y.units, scale: x.scale + y.scale });
}

/** Sum of decimal strings (empty → "0"). */
export function sum(values: readonly In[]): string {
  return values.reduce<string>((acc, v) => add(acc, v), "0");
}

export function cmp(a: In, b: In): -1 | 0 | 1 {
  const [x, y] = align(parse(a), parse(b));
  return x < y ? -1 : x > y ? 1 : 0;
}

export const eq = (a: In, b: In) => cmp(a, b) === 0;
export const lt = (a: In, b: In) => cmp(a, b) < 0;
export const gt = (a: In, b: In) => cmp(a, b) > 0;
export const isZero = (a: In) => parse(a).units === BigInt(0);
export const isNegative = (a: In) => parse(a).units < BigInt(0);

export function neg(a: In): string {
  const x = parse(a);
  return format({ units: -x.units, scale: x.scale });
}

/** Round half up (away from zero on .5) to `decimals` places. */
export function round(a: In, decimals: number): string {
  const x = parse(a);
  if (x.scale <= decimals) return format({ units: x.units * pow10(decimals - x.scale), scale: decimals });
  const drop = pow10(x.scale - decimals);
  const negative = x.units < BigInt(0);
  const abs = negative ? -x.units : x.units;
  let q = abs / drop;
  if ((abs % drop) * BigInt(2) >= drop) q += BigInt(1);
  return format({ units: negative ? -q : q, scale: decimals });
}

/**
 * Divide, rounded half up to `decimals` places. Used for rates and ratios (never for money totals, which are
 * exact sums). Throws on division by zero.
 */
export function div(a: In, b: In, decimals = 6): string {
  const x = parse(a);
  const y = parse(b);
  if (y.units === BigInt(0)) throw new Error("Division by zero");
  // a/b = (xu/10^xs)/(yu/10^ys); scale up so the integer quotient has decimals+1 places, then round.
  const extra = decimals + 1;
  const num = x.units * pow10(y.scale + extra);
  const den = y.units * pow10(x.scale);
  const q = num / den;
  return round(format({ units: q, scale: extra }), decimals);
}

/** Trim trailing zeros ("12.500" → "12.5", "3.000" → "3"). */
export function normalize(a: In): string {
  const s = format(parse(a));
  return s.includes(".") ? s.replace(/\.?0+$/, "") : s;
}

/** Money rounded once, half up, to the currency's minor unit (ISO 4217: JPY 0, USD 2, KWD 3). */
export function roundMoney(amount: In, currency: string): string {
  return round(amount, currencyMinorUnits(currency));
}

/** Totals per currency, in first-seen order: `[{amount, currency}]`. Never converts between currencies. */
export function totalsByCurrency<T>(items: readonly T[], pick: (item: T) => { amount: string | null | undefined; currency: string | null | undefined } | null): { amount: string; currency: string }[] {
  const out = new Map<string, string>();
  for (const it of items) {
    const m = pick(it);
    if (!m || m.amount === null || m.amount === undefined || !m.currency) continue;
    out.set(m.currency, add(out.get(m.currency) ?? "0", m.amount));
  }
  return [...out].map(([currency, amount]) => ({ amount: roundMoney(amount, currency), currency }));
}
