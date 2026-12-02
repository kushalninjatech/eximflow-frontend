/**
 * Locale-aware display formatting (plan §3.5, §7). Everything here reads the current locale context
 * (lib/locale-context.ts: UI locale, format locale, user/workspace time zone), which the I18nProvider and
 * the /me sync keep up to date. Pass explicit options to override per call.
 *
 * Money stays a decimal string until display and is formatted from that string (never via a float):
 * minor units follow ISO 4217 (JPY 0, USD 2, KWD 3) and are never rounded silently — extra non-zero
 * decimals in the amount are shown, not dropped.
 */
import type { Money, Quantity, Tone } from "@/lib/api/core/types";
import { getLocaleContext } from "@/lib/locale-context";
import { activeMessages } from "@/lib/i18n/messages";
import { makeTranslator, type T } from "@/lib/i18n/translator";
import { isLocale, localeDir } from "@/lib/i18n/config";

/* ------------------------------------------------------------------ */
/* internals                                                           */
/* ------------------------------------------------------------------ */

const MINUS = "−";

/**
 * Right-to-left UI with a left-to-right format locale (an Arabic reader in a workspace that formats in en-IN):
 * "19 Nov, 22:51 IST" or "15,600 kg" inside right-to-left text would be reordered by the bidi algorithm
 * ("Nov, 22:51 IST 19"). Wrapping the value in FIRST STRONG ISOLATE … POP DIRECTIONAL ISOLATE keeps it in its own
 * reading order wherever it lands (text, t() messages, aria-labels). Left-to-right UIs get the plain string.
 */
function iso(text: string, locale: string = getLocaleContext().formatLocale): string {
  if (localeDir(getLocaleContext().uiLocale) !== "rtl" || localeDir(locale) === "rtl") return text;
  return `\u2068${text}\u2069`;
}
const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat | Intl.RelativeTimeFormat>();

function nf(locale: string, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = `n|${locale}|${JSON.stringify(opts)}`;
  let f = cache.get(key) as Intl.NumberFormat | undefined;
  if (!f) {
    f = new Intl.NumberFormat(locale, opts);
    cache.set(key, f);
  }
  return f;
}

function dtf(locale: string, opts: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `d|${locale}|${JSON.stringify(opts)}`;
  let f = cache.get(key) as Intl.DateTimeFormat | undefined;
  if (!f) {
    f = new Intl.DateTimeFormat(locale, opts);
    cache.set(key, f);
  }
  return f;
}

function rtf(locale: string): Intl.RelativeTimeFormat {
  const key = `r|${locale}`;
  let f = cache.get(key) as Intl.RelativeTimeFormat | undefined;
  if (!f) {
    f = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "narrow" });
    cache.set(key, f);
  }
  return f;
}

function fmtLocale(override?: string): string {
  return override ?? getLocaleContext().formatLocale;
}

function tz(override?: string): string {
  return override ?? getLocaleContext().timeZone;
}

let tCache: { key: unknown; locale: string; t: T<"common"> } | null = null;
function tc(): T<"common"> {
  const { uiLocale } = getLocaleContext();
  const messages = activeMessages();
  if (!tCache || tCache.key !== messages || tCache.locale !== uiLocale) {
    tCache = { key: messages, locale: uiLocale, t: makeTranslator("common", isLocale(uiLocale) ? uiLocale : "en", messages) };
  }
  return tCache.t;
}

const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?$/;

/** Parses a decimal string into sign, integer digits and fraction digits. Throws on anything else. */
export function parseDecimal(value: string): { negative: boolean; int: string; frac: string } {
  const m = DECIMAL.exec(value.trim());
  if (!m) throw new Error(`Not a decimal: "${value}"`);
  const int = m[2].replace(/^0+(?=\d)/, "");
  const frac = m[3] ?? "";
  const zero = /^0*$/.test(int + frac);
  return { negative: m[1] === "-" && !zero, int, frac };
}

/** The absolute value of a decimal string, as a string (exact). */
function absDecimal(value: string): string {
  const { int, frac } = parseDecimal(value);
  return frac ? `${int}.${frac}` : int;
}

/** Fraction digits that carry a non-zero value ("12.3400" → 2). */
function significantDecimals(frac: string): number {
  return frac.replace(/0+$/, "").length;
}

/** ISO 4217 minor units for a currency (JPY 0, USD 2, KWD 3). Unknown codes → 2. */
export function currencyMinorUnits(currency: string): number {
  try {
    return nf("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  } catch {
    return 2;
  }
}

/* ------------------------------------------------------------------ */
/* money                                                               */
/* ------------------------------------------------------------------ */

export type NegativeStyle = "minus" | "parens";

export interface MoneyFormatOptions {
  /** Fixed number of decimals (e.g. 0 for KPI cards). Default: ISO minor units, extended to show any non-zero extra digits. */
  decimals?: number;
  /** "symbol" ($12.00, default), "code" (12.00 USD, finance tables), "none" (12.00). */
  display?: "symbol" | "code" | "none";
  /** "minus" (−12.00, default) or "parens" ((12.00), finance tables). */
  negative?: NegativeStyle;
  locale?: string;
}

export interface MoneyParts {
  negative: boolean;
  /** Grouped absolute amount without currency, e.g. "12,450.00". */
  amount: string;
  /** Symbol as the locale writes it ("$", "€", "₹") or the code when there is none. */
  symbol: string;
  currency: string;
  /** Whether the symbol sits before the amount in this locale. */
  symbolFirst: boolean;
}

/**
 * Locale for a money amount. South Asian locales group in lakhs/crores only for rupee amounts; other
 * currencies use the language's international grouping ($120,000 not $1,20,000), as finance teams write them.
 */
function moneyLocale(locale: string, currency: string): string {
  const m = /^([a-z]{2,3})-IN$/i.exec(locale);
  if (!m || currency === "INR") return locale;
  return m[1].toLowerCase() === "en" ? "en-US" : m[1];
}

/** The locale to group an amount of `currency` in: lakhs and crores only for rupees ("en-IN" + USD → "en-US"). */
export function moneyFormatLocale(currency: string, locale?: string): string {
  return moneyLocale(fmtLocale(locale), currency);
}

/** Decimal places to show for an amount: explicit, else max(minor units, its non-zero decimals). */
function moneyDecimals(m: Money, explicit?: number): number {
  if (explicit !== undefined) return explicit;
  const minor = currencyMinorUnits(m.currency);
  return Math.max(minor, significantDecimals(parseDecimal(m.amount).frac));
}

/** The pieces of a money value, for layouts that style amount and currency separately. */
export function formatMoneyParts(m: Money, opts: Pick<MoneyFormatOptions, "decimals" | "locale"> = {}): MoneyParts {
  const locale = moneyLocale(fmtLocale(opts.locale), m.currency);
  const { negative } = parseDecimal(m.amount);
  const d = moneyDecimals(m, opts.decimals);
  let symbol = m.currency;
  let symbolFirst = true;
  let amount: string;
  try {
    const parts = nf(locale, { style: "currency", currency: m.currency, currencyDisplay: "narrowSymbol", minimumFractionDigits: d, maximumFractionDigits: d }).formatToParts(
      absDecimal(m.amount) as unknown as number,
    );
    const ci = parts.findIndex((p) => p.type === "currency");
    const ni = parts.findIndex((p) => p.type === "integer");
    symbol = parts[ci]?.value ?? m.currency;
    symbolFirst = ci > -1 && ci < ni;
    amount = parts
      .filter((p) => p.type !== "currency" && p.type !== "literal" && p.type !== "minusSign")
      .map((p) => p.value)
      .join("");
  } catch {
    amount = formatDecimal(absDecimal(m.amount), d, locale);
  }
  return { negative, amount, symbol, currency: m.currency, symbolFirst };
}

/**
 * Exact money, e.g. "$64,200.00", "₹12,50,000", "64,200.00 USD" (display: "code"), "($12.50)" (negative: "parens").
 * Uses the user's format locale for grouping and symbol position.
 */
export function formatMoney(m: Money, opts: MoneyFormatOptions = {}): string {
  const p = formatMoneyParts(m, opts);
  const display = opts.display ?? "symbol";
  let body: string;
  if (display === "code") body = `${p.amount} ${p.currency}`;
  else if (display === "none") body = p.amount;
  else {
    const sym = p.symbol;
    const spaced = /^[A-Z]{2,}$/.test(sym) || sym.length > 1 ? `${sym} ` : sym;
    body = p.symbolFirst ? `${spaced}${p.amount}` : `${p.amount} ${sym}`;
  }
  if (!p.negative) return iso(body);
  return iso((opts.negative ?? "minus") === "parens" ? `(${body})` : `${MINUS}${body}`);
}

/** Compact money for KPIs: "$1.84M", "$212K", "₹4.2L", "€3.5 Mio." — three significant digits. */
export function formatMoneyCompact(m: Money): string {
  const locale = moneyLocale(fmtLocale(), m.currency);
  const { negative } = parseDecimal(m.amount);
  let out: string;
  try {
    out = nf(locale, { style: "currency", currency: m.currency, currencyDisplay: "narrowSymbol", notation: "compact", maximumSignificantDigits: 3 }).format(
      absDecimal(m.amount) as unknown as number,
    );
  } catch {
    out = `${m.currency} ${absDecimal(m.amount)}`;
  }
  return iso(negative ? `${MINUS}${out}` : out);
}

/**
 * Base-currency equivalent with its rate and date (plan §3.5): "₹10,37,420.00 at 83.33 on 28 Nov".
 * `base` is the converted amount the backend computed; the UI never converts on its own.
 */
export function formatBaseEquivalent(base: Money, rate: string, rateDate: string, opts: MoneyFormatOptions = {}): string {
  return tc()("format.baseEquivalent", {
    amount: formatMoney(base, opts),
    rate: formatDecimal(rate, undefined, opts.locale),
    date: formatDate(rateDate, { day: "numeric", month: "short" }),
  });
}

/* ------------------------------------------------------------------ */
/* numbers and quantities                                              */
/* ------------------------------------------------------------------ */

/**
 * Exact decimal string with grouping. `decimals` fixes the places; by default the value's own precision is
 * kept ("18.400" → "18.400"). Accepts numbers for counts.
 */
export function formatDecimal(value: string | number, decimals?: number, locale?: string): string {
  const s = typeof value === "number" ? String(value) : value;
  const { negative, frac } = parseDecimal(s);
  const d = decimals ?? frac.length;
  const out = nf(fmtLocale(locale), { minimumFractionDigits: d, maximumFractionDigits: d }).format(absDecimal(s) as unknown as number);
  return negative ? `${MINUS}${out}` : out;
}

/** Grouped number, e.g. formatNumber(1200) → "1,200", formatNumber("3.5", 2) → "3.50". */
export function formatNumber(n: number | string, decimals = 0, locale?: string): string {
  return formatDecimal(typeof n === "number" ? String(n) : n, decimals, locale);
}

/** A quantity always carries its unit: "18.400 MT", "80 drums". Keeps the value's precision unless `decimals`. */
export function formatQuantity(q: Quantity, opts: { decimals?: number; locale?: string } = {}): string {
  return iso(`${formatDecimal(q.value, opts.decimals, opts.locale)} ${q.unit}`);
}

/** "12.5%" from a 0–1 ratio. */
export function formatPercent(ratio: number, decimals = 0, locale?: string): string {
  return nf(fmtLocale(locale), { style: "percent", minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(ratio);
}

/** "97% confident" — confidence is always a plain percentage. */
export function formatConfidence(c: number): string {
  return tc()("format.confident", { percent: Math.round(c * 100) });
}

/* ------------------------------------------------------------------ */
/* dates and times                                                     */
/* ------------------------------------------------------------------ */

type DateInput = string | number | Date;
const toDate = (d: DateInput) => (d instanceof Date ? d : new Date(d));

/** "18:00" in the user's zone (or `timeZone`): 24-hour unless `hour12`. */
export function formatTime(at: DateInput, timeZone?: string, opts: { hour12?: boolean; locale?: string } = {}): string {
  const locale = fmtLocale(opts.locale);
  return iso(dtf(locale, { hour: "2-digit", minute: "2-digit", hourCycle: opts.hour12 ? "h12" : "h23", timeZone: tz(timeZone) }).format(toDate(at)), locale);
}

/** "1 Dec" by default; any Intl date options; in the user's zone unless `timeZone`. */
export function formatDate(at: DateInput, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }, timeZone?: string, locale?: string): string {
  const loc = fmtLocale(locale);
  return iso(dtf(loc, { ...opts, timeZone: tz(timeZone) }).format(toDate(at)), loc);
}

/** "1 Dec 2026, 18:00" */
export function formatDateTime(at: DateInput, opts: { timeZone?: string; year?: boolean; zone?: boolean; locale?: string } = {}): string {
  const locale = fmtLocale(opts.locale);
  const text = dtf(locale, {
    day: "numeric",
    month: "short",
    ...(opts.year ? { year: "numeric" } : {}),
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    ...(opts.zone ? { timeZoneName: "short" } : {}),
    timeZone: tz(opts.timeZone),
  }).format(toDate(at));
  return iso(text, locale);
}

/** Short zone name for an instant in a zone: "IST", "GMT+4", "CET". */
export function formatZoneName(timeZone: string, at: DateInput = Date.now(), locale?: string): string {
  const parts = dtf(fmtLocale(locale), { timeZoneName: "short", timeZone }).formatToParts(toDate(at));
  return parts.find((p) => p.type === "timeZoneName")?.value ?? timeZone;
}

/**
 * A deadline in the zone of the place that matters and in the viewer's zone (plan §3.5):
 * { place: "1 Dec, 18:00 IST", viewer: "1 Dec, 13:30 CET", same: false }.
 */
export function formatInZones(iso: DateInput, placeTimeZone: string, viewerTimeZone?: string): { place: string; viewer: string; same: boolean } {
  const viewerTz = tz(viewerTimeZone);
  const place = formatDateTime(iso, { timeZone: placeTimeZone, zone: true });
  const viewer = formatDateTime(iso, { timeZone: viewerTz, zone: true });
  const same = formatZoneName(placeTimeZone, iso) === formatZoneName(viewerTz, iso) && formatTime(iso, placeTimeZone) === formatTime(iso, viewerTz);
  return { place, viewer, same };
}

/** "Tuesday, 1 December" */
export function formatLongDate(d: DateInput = new Date(), timeZone?: string, locale?: string): string {
  const loc = fmtLocale(locale);
  return iso(dtf(loc, { weekday: "long", day: "numeric", month: "long", timeZone: tz(timeZone) }).format(toDate(d)), loc);
}

/** "Good morning" / "Good afternoon" / "Good evening" in the user's zone. */
export function greeting(d: DateInput = new Date(), timeZone?: string): string {
  const h = Number(dtf("en-GB", { hour: "numeric", hourCycle: "h23", timeZone: tz(timeZone) }).format(toDate(d)));
  const key = h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
  return tc()(`format.greeting.${key}`);
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "in 6h", "3d ago", "now" — relative to `now`; the absolute date belongs in a tooltip. */
export function formatRelative(at: DateInput, now: number = Date.now(), locale?: string): string {
  const diff = toDate(at).getTime() - now;
  const abs = Math.abs(diff);
  const loc = fmtLocale(locale);
  const f = rtf(loc);
  if (abs < MIN) return tc()("time.now");
  const [n, unit]: [number, Intl.RelativeTimeFormatUnit] =
    abs < HOUR ? [diff / MIN, "minute"] : abs < DAY ? [diff / HOUR, "hour"] : abs < 30 * DAY ? [diff / DAY, "day"] : abs < 365 * DAY ? [diff / (30 * DAY), "month"] : [diff / (365 * DAY), "year"];
  return iso(f.format(Math.round(n), unit), loc);
}

/** "14h 10m", "1d 4h", "45m"; negative durations read "overdue 3d". */
export function formatDuration(ms: number): string {
  const t = tc();
  const overdue = ms < 0;
  const total = Math.floor(Math.abs(ms) / MIN);
  const d = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  const body = d > 0 ? (h ? t("format.duration.dh", { d, h }) : t("format.duration.d", { d })) : h > 0 ? t("format.duration.hm", { h, m }) : t("format.duration.m", { m });
  return iso(overdue ? t("format.overdue", { duration: body }) : body);
}

/** "HH:MM:SS" countdown clock. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/**
 * Countdown tone (plan §3.5): more than 48 h → neutral ink, 48 h or less → warn, 6 h or less or missed → block.
 */
export function countdownTone(dueIso: DateInput, now: number = Date.now()): Extract<Tone, "neutral" | "warn" | "block"> {
  const left = toDate(dueIso).getTime() - now;
  if (left <= 6 * HOUR) return "block";
  if (left <= 48 * HOUR) return "warn";
  return "neutral";
}

/** Countdown text and tone together: { text: "1d 4h", tone: "warn", missed: false }. */
export function formatCountdown(dueIso: DateInput, now: number = Date.now()): { text: string; tone: ReturnType<typeof countdownTone>; missed: boolean } {
  const left = toDate(dueIso).getTime() - now;
  return { text: formatDuration(left), tone: countdownTone(dueIso, now), missed: left < 0 };
}

/* ------------------------------------------------------------------ */
/* week and fiscal year (plan §7)                                      */
/* ------------------------------------------------------------------ */

/** CLDR's week start by region where it isn't Monday (used when the runtime has no Intl.Locale week info). */
const SUNDAY_FIRST = new Set("AG AS BD BR BS BT BW BZ CA CN CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW".split(" "));
const SATURDAY_FIRST = new Set("AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY".split(" "));

/** The first day of the week a locale's region uses: 1 = Monday … 6 = Saturday, 7 = Sunday (ISO numbering). */
export function localeFirstDayOfWeek(locale: string): number {
  try {
    const loc = new Intl.Locale(locale) as Intl.Locale & { weekInfo?: { firstDay: number }; getWeekInfo?: () => { firstDay: number } };
    const info = loc.getWeekInfo?.() ?? loc.weekInfo;
    if (info?.firstDay) return info.firstDay;
    const region = loc.maximize().region ?? "";
    if (SUNDAY_FIRST.has(region)) return 7;
    if (SATURDAY_FIRST.has(region)) return 6;
  } catch {
    /* unknown tag: Monday */
  }
  return 1;
}

/** The viewer's first day of the week: their own choice, else the workspace locale's (ISO: 1 Monday … 7 Sunday). */
export function getFirstDayOfWeek(): number {
  const ctx = getLocaleContext();
  return ctx.firstDayOfWeek && ctx.firstDayOfWeek >= 1 && ctx.firstDayOfWeek <= 7 ? ctx.firstDayOfWeek : localeFirstDayOfWeek(ctx.formatLocale);
}

/** ISO weekday (1 Monday … 7 Sunday) of a YYYY-MM-DD day. */
export function isoWeekdayOf(day: string): number {
  const w = new Date(`${day.slice(0, 10)}T00:00:00Z`).getUTCDay();
  return w === 0 ? 7 : w;
}

/** The seven ISO weekdays in display order, starting on `first` (default: the viewer's first day). */
export function weekdayOrder(first: number = getFirstDayOfWeek()): number[] {
  return Array.from({ length: 7 }, (_, i) => ((first - 1 + i) % 7) + 1);
}

/** The UI's language for Intl names; the pseudo-locales (en-XA accented, ar-XB right-to-left) are English underneath. */
export function uiLanguage(): string {
  const l = getLocaleContext().uiLocale;
  return /-X[AB]$/.test(l) ? "en" : l;
}

/** Weekday names in the UI language, in the viewer's week order: ["Mon", "Tue", …] or ["Sun", "Mon", …]. */
export function weekdayNames(style: "short" | "narrow" | "long" = "short", first: number = getFirstDayOfWeek()): string[] {
  const f = dtf(uiLanguage(), { weekday: style, timeZone: "UTC" });
  // 2024-01-01 was a Monday: ISO weekday n is 2024-01-0n.
  return weekdayOrder(first).map((n) => f.format(new Date(Date.UTC(2024, 0, n))));
}

/** The workspace's fiscal year start month (1 January … 12 December). */
export function getFiscalYearStartMonth(): number {
  const m = getLocaleContext().fiscalYearStartMonth;
  return m && m >= 1 && m <= 12 ? m : 1;
}

export interface FiscalYear {
  /** The calendar year the fiscal year starts in. */
  startYear: number;
  /** First and last day, YYYY-MM-DD. */
  from: string;
  to: string;
  /** "FY 2026" for a calendar fiscal year, "FY 2026–27" when it spans two calendar years. */
  label: string;
}

/** The fiscal year a day (YYYY-MM-DD or ISO instant, read in the workspace's zone) falls in. */
export function fiscalYearOf(date: DateInput, startMonth: number = getFiscalYearStartMonth()): FiscalYear {
  const day = typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : dtf("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: getLocaleContext().workspaceTimeZone ?? tz() }).format(toDate(date));
  const y = Number(day.slice(0, 4));
  const m = Number(day.slice(5, 7));
  const startYear = m >= startMonth ? y : y - 1;
  const pad = (n: number) => String(n).padStart(2, "0");
  const from = `${startYear}-${pad(startMonth)}-01`;
  const end = new Date(Date.UTC(startYear + 1, startMonth - 1, 0));
  const to = end.toISOString().slice(0, 10);
  const label = startMonth === 1 ? tc()("format.fiscalYear", { year: String(startYear) }) : tc()("format.fiscalYearSpan", { start: String(startYear), end: String(startYear + 1).slice(2) });
  return { startYear, from, to, label };
}

/** A month's name in the UI language, for sentences ("Fiscal year starts in April"): monthName(4) → "April". */
export function monthName(month: number, style: "long" | "short" = "long"): string {
  return dtf(uiLanguage(), { month: style, timeZone: "UTC" }).format(new Date(Date.UTC(2024, Math.min(12, Math.max(1, month)) - 1, 15)));
}
