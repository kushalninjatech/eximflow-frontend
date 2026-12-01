import type { Money } from "@/lib/api/core/types";

/**
 * Exact decimal arithmetic for Money (CLAUDE.md rule 3). Amounts are parsed into integer
 * minor units (10^-SCALE) as BigInt, summed, and printed back as decimal strings.
 * Currencies are never mixed: summing two currencies throws.
 */
const SCALE = 4;

function pow10(n: number): bigint {
  let r = BigInt(1);
  for (let i = 0; i < n; i++) r *= BigInt(10);
  return r;
}

const UNIT = pow10(SCALE);

/** "84600.5" → 846005000n (at 4 decimals). Rejects anything that isn't a plain decimal. */
export function toMinor(amount: string): bigint {
  const m = /^(-)?(\d+)(?:\.(\d+))?$/.exec(amount.trim());
  if (!m) throw new Error(`Not a decimal amount: "${amount}"`);
  const [, neg, whole, frac = ""] = m;
  if (frac.length > SCALE && /[1-9]/.test(frac.slice(SCALE))) throw new Error(`More than ${SCALE} decimals: "${amount}"`);
  const minor = BigInt(whole) * UNIT + BigInt((frac.slice(0, SCALE) || "0").padEnd(SCALE, "0"));
  return neg ? -minor : minor;
}

/** 846005000n → "84600.5000" */
export function fromMinor(minor: bigint): string {
  const neg = minor < BigInt(0);
  const abs = neg ? -minor : minor;
  const whole = abs / UNIT;
  const frac = (abs % UNIT).toString().padStart(SCALE, "0");
  return `${neg ? "-" : ""}${whole.toString()}.${frac}`;
}

/** Exact sum of amounts in one currency. An empty list sums to zero in `currency`. */
export function sumMoney(items: Money[], currency: string): Money {
  let total = BigInt(0);
  for (const m of items) {
    if (m.currency !== currency) throw new Error(`Cannot add ${m.currency} to ${currency} without a converted figure`);
    total += toMinor(m.amount);
  }
  return { amount: fromMinor(total), currency };
}

export function subtractMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new Error(`Cannot subtract ${b.currency} from ${a.currency}`);
  return { amount: fromMinor(toMinor(a.amount) - toMinor(b.amount)), currency: a.currency };
}

export function compareMoney(a: Money, b: Money): number {
  if (a.currency !== b.currency) throw new Error(`Cannot compare ${a.currency} with ${b.currency}`);
  const d = toMinor(a.amount) - toMinor(b.amount);
  return d === BigInt(0) ? 0 : d < BigInt(0) ? -1 : 1;
}

export function isZero(m: Money): boolean {
  return toMinor(m.amount) === BigInt(0);
}

/** True when `amount` is a well-formed, positive decimal string (form validation). */
export function isPositiveAmount(amount: string): boolean {
  try {
    return toMinor(amount) > BigInt(0);
  } catch {
    return false;
  }
}

/**
 * Convert with an explicit rate from the data (e.g. "1.0850"), rounding half-up to cents.
 * Exact: integer minor units × integer rate units, no floats.
 */
export function convertMoney(m: Money, rate: string, to: string): Money {
  const product = toMinor(m.amount) * toMinor(rate); // scale 2×SCALE
  const cents = pow10(SCALE + SCALE - 2);
  const neg = product < BigInt(0);
  const abs = neg ? -product : product;
  let rounded = abs / cents;
  if ((abs % cents) * BigInt(2) >= cents) rounded += BigInt(1);
  const minor = rounded * pow10(SCALE - 2);
  return { amount: fromMinor(neg ? -minor : minor), currency: to };
}
