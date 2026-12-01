/** Sign-up defaults: the usual book currency for a country, and the IANA zones for the profile picker. */

/** The currency a company in that country usually keeps its books in (editable on sign-up). */
const HOME_CURRENCY: Record<string, string> = {
  AE: "AED", AR: "ARS", AU: "AUD", BD: "BDT", BH: "BHD", BR: "BRL", CA: "CAD", CH: "CHF", CL: "CLP", CN: "CNY", CO: "COP", CZ: "CZK",
  DK: "DKK", EG: "EGP", GB: "GBP", GH: "GHS", HK: "HKD", HU: "HUF", ID: "IDR", IL: "ILS", IN: "INR", JP: "JPY", KE: "KES", KR: "KRW",
  KW: "KWD", LK: "LKR", MA: "MAD", MX: "MXN", MY: "MYR", NG: "NGN", NO: "NOK", NZ: "NZD", OM: "OMR", PE: "PEN", PH: "PHP", PK: "PKR",
  PL: "PLN", QA: "QAR", RO: "RON", SA: "SAR", SE: "SEK", SG: "SGD", TH: "THB", TR: "TRY", TW: "TWD", TZ: "TZS", UA: "UAH", UG: "UGX",
  US: "USD", VN: "VND", ZA: "ZAR",
};
const EURO = new Set("AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK".split(" "));

export function homeCurrency(country: string): string {
  return EURO.has(country) ? "EUR" : (HOME_CURRENCY[country] ?? "USD");
}

export function timeZones(): string[] {
  try {
    const all = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (all?.length) return all;
  } catch {
    /* fall through */
  }
  return ["UTC", "Europe/London", "Europe/Berlin", "Asia/Dubai", "Asia/Kolkata", "Asia/Singapore", "Asia/Shanghai", "Asia/Tokyo", "America/New_York", "America/Sao_Paulo", "Africa/Nairobi", "Australia/Sydney"];
}
