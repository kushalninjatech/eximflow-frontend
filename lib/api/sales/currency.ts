/**
 * ISO 4217 minor units for pricing (backend app/validators/iso.py). Every printed amount is
 * rounded once to its currency's minor unit: JPY 0, USD 2, KWD 3.
 *
 * The table is the reference currency list (F0 ui, `lib/api/reference/data/currencies`, generated
 * from the backend seed), so pricing knows exactly the currencies the server knows and refuses the
 * rest, as the backend does. Display formatting uses `currencyMinorUnits` from lib/format.
 */
import { CURRENCIES } from "@/lib/api/reference/data/currencies";

const MINOR: ReadonlyMap<string, number> = new Map(CURRENCIES.map((c) => [c.code, c.minor_units ?? 2]));

/** Minor units of an ISO 4217 code, or null when it isn't a currency we price in. */
export function minorUnits(currency: string): number | null {
  const code = currency.trim().toUpperCase();
  if (code !== currency) return null;
  return MINOR.get(code) ?? null;
}

export function isKnownCurrency(currency: string): boolean {
  return minorUnits(currency) !== null;
}
