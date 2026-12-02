/**
 * Exact money and quantity display for the primitives (MoneyText, MoneyInput, QuantityText, Stat), on the
 * exact-decimal helpers in ./decimal. Minor units come from lib/format (f0-core).
 */
import { currencyMinorUnits } from "@/lib/format";
import { UNITS } from "@/lib/api/reference/data/units";
import { div, formatDecimal, isNegative, mul, negate, normalize } from "./decimal";

/** ISO 4217 minor units from the platform (JPY 0, BHD 3, USD 2). */
export function minorUnits(currency: string): number {
  return currencyMinorUnits(currency);
}

/** Currency symbol in a locale ("$", "€", "₹"), or the code when the platform has none. */
export function currencySymbol(currency: string, locale = "en"): string {
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0).find((p) => p.type === "currency")?.value ?? currency;
  } catch {
    return currency;
  }
}

export interface MoneyFormatOptions {
  locale?: string;
  /** Parentheses for negatives (finance tables). */
  accounting?: boolean;
  /** Always show the sign (deltas). */
  signed?: boolean;
  /** Override the ISO minor units (e.g. unit prices with 4 decimals). */
  digits?: number;
}

/**
 * The locale to group a money amount in. South Asian locales group in lakhs and crores only for rupees; any other
 * currency uses the language's international grouping ($176,250 not $1,76,250), the same rule as lib/format.
 */
export function moneyLocale(locale: string, currency: string): string {
  const m = /^([a-z]{2,3})-IN$/i.exec(locale);
  if (!m || currency.toUpperCase() === "INR") return locale;
  return m[1].toLowerCase() === "en" ? "en-US" : m[1];
}

/** "12,450.00" for amount "12450" in USD; never rounds silently (extra digits are kept). */
export function formatAmount(amount: string, currency: string, opts: MoneyFormatOptions = {}): string {
  const digits = opts.digits ?? minorUnits(currency);
  const neg = isNegative(amount);
  const body = formatDecimal(neg ? negate(amount) : amount, moneyLocale(opts.locale ?? "en", currency), { minDigits: digits, maxDigits: digits });
  if (neg) return opts.accounting ? `(${body})` : `−${body}`;
  return opts.signed && normalize(amount) !== "0" ? `+${body}` : body;
}

/** "12,450.00 USD" */
export function formatMoneyText(amount: string, currency: string, opts: MoneyFormatOptions = {}): string {
  return `${formatAmount(amount, currency, opts)} ${currency}`;
}

/** Compact "1.84M", "212K" (KPIs only; tooltips carry the exact amount). */
export function formatCompact(amount: string, locale = "en"): string {
  return new Intl.NumberFormat(locale, { notation: "compact", maximumFractionDigits: 2 }).format(Number(amount));
}

export type UnitInfo = (typeof UNITS)[number];

const BY_CODE = new Map(UNITS.map((u) => [u.code, u]));
const BY_SYMBOL = new Map(UNITS.filter((u) => u.symbol).map((u) => [u.symbol!.toLowerCase(), u]));

/** Resolve a unit by UN/ECE code ("KGM"), symbol ("kg") or the trade short forms ("MT"). */
export function unitInfo(code: string): UnitInfo | undefined {
  const alias: Record<string, string> = { MT: "TNE", KG: "KGM", KGS: "KGM", LTR: "LTR", L: "LTR", M3: "MTQ", CBM: "MTQ", PCS: "H87", PCE: "H87", NOS: "H87", LBS: "LBR", LB: "LBR" };
  return BY_CODE.get(code) ?? BY_CODE.get(alias[code.toUpperCase()] ?? "") ?? BY_SYMBOL.get(code.toLowerCase());
}

/** Exact conversion between two units of the same kind, or null if they don't convert. */
export function convertQuantity(value: string, from: string, to: string, scale = 6): string | null {
  const a = unitInfo(from);
  const b = unitInfo(to);
  if (!a || !b || a.kind !== b.kind || !a.factor_to_base || !b.factor_to_base) return null;
  if (a.code === b.code) return normalize(value);
  return div(mul(value, a.factor_to_base), b.factor_to_base, scale);
}

/** Units of the same kind as `code`, for "= 18,400 kg · 40,565 lb" hints. */
export function siblingUnits(code: string): UnitInfo[] {
  const u = unitInfo(code);
  if (!u) return [];
  return UNITS.filter((x) => x.kind === u.kind && x.code !== u.code && x.factor_to_base);
}

const TRADE_LABEL: Record<string, string> = { TNE: "MT", MTQ: "CBM", H87: "pcs", C62: "pcs", PCE: "pcs" };

/** Short label for a unit: trade usage first ("MT", "CBM"), then the symbol ("kg"), else the code. */
export function unitLabel(code: string): string {
  const u = unitInfo(code);
  return TRADE_LABEL[u?.code ?? code] ?? u?.symbol ?? code;
}

/** Packaging and count units read as words ("80 drums"); returns the message key, or null for symbol units. */
export function unitWordKey(code: string): string | null {
  const u = unitInfo(code);
  if (!u) return null;
  return u.kind === "packaging" || (u.kind === "count" && !u.symbol && !TRADE_LABEL[u.code]) ? `unit.${u.code}` : null;
}
