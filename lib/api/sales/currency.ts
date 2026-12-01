/**
 * ISO 4217 minor units for pricing (backend app/validators/iso.py). Every printed amount is
 * rounded once to its currency's minor unit: JPY 0, USD 2, KWD 3.
 *
 * Display formatting uses `currencyMinorUnits` from lib/format (Intl, unknown → 2). Pricing needs
 * more: an unknown code must be refused, as the backend does, so this keeps its own table.
 * F0-STANDIN: replace KNOWN with the currency list from lib/api/reference (F0 ui) once it lands.
 */
const ZERO_DECIMAL = new Set(["BIF", "CLP", "DJF", "GNF", "ISK", "JPY", "KMF", "KRW", "PYG", "RWF", "UGX", "UYI", "VND", "VUV", "XAF", "XOF", "XPF"]);
const THREE_DECIMAL = new Set(["BHD", "IQD", "JOD", "KWD", "LYD", "OMR", "TND"]);
const FOUR_DECIMAL = new Set(["CLF", "UYW"]);

/** Currencies the backend knows (a pragmatic subset of ISO 4217; anything else is refused). */
const KNOWN = new Set([
  ...ZERO_DECIMAL,
  ...THREE_DECIMAL,
  ...FOUR_DECIMAL,
  "AED", "ARS", "AUD", "BDT", "BRL", "CAD", "CHF", "CNY", "COP", "CZK", "DKK", "EGP", "EUR", "GBP", "GHS", "HKD",
  "HUF", "IDR", "ILS", "INR", "KES", "LKR", "MAD", "MXN", "MYR", "NGN", "NOK", "NPR", "NZD", "PEN", "PHP", "PKR",
  "PLN", "QAR", "RON", "RUB", "SAR", "SEK", "SGD", "THB", "TRY", "TWD", "TZS", "UAH", "USD", "ZAR", "ZMW", "ETB",
]);

/** Minor units of an ISO 4217 code, or null when it isn't a currency we price in. */
export function minorUnits(currency: string): number | null {
  const code = currency.trim().toUpperCase();
  if (code !== currency || !KNOWN.has(code)) return null;
  if (ZERO_DECIMAL.has(code)) return 0;
  if (THREE_DECIMAL.has(code)) return 3;
  if (FOUR_DECIMAL.has(code)) return 4;
  return 2;
}

export function isKnownCurrency(currency: string): boolean {
  return minorUnits(currency) !== null;
}
