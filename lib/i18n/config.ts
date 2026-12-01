/**
 * Locales and namespaces (plan §2 i18n, §7 global). English is the source catalogue; every other locale
 * falls back to English key by key. `en-XA` is a generated pseudo-locale (accented + 30% longer) to catch
 * hard-coded strings and truncation; `ar-XB` renders English right-to-left to test mirroring.
 */

export const NAMESPACES = [
  "common",
  "shell",
  "auth",
  "ui",
  "patterns",
  "onboarding",
  "settings",
  "data",
  "home",
  "tasks",
  "inbox",
  "parties",
  "products",
  "purchasing",
  "sales",
  "shipments",
  "shipment-ops",
  "documents",
  "print",
  "customs",
  "lc",
  "money",
  "proceeds",
  "reports",
  "risk",
  "portals",
  "ai",
  "purser",
] as const;
export type Namespace = (typeof NAMESPACES)[number];

export const LOCALES = [
  "en",
  "es",
  "fr",
  "de",
  "pt",
  "tr",
  "ar",
  "he",
  "hi",
  "zh",
  "ja",
  "ko",
  "vi",
  "en-XA",
  "ar-XB",
] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_COOKIE = "ef_locale";
export const PSEUDO_LOCALES: readonly Locale[] = ["en-XA", "ar-XB"];

const RTL_LANGS = new Set(["ar", "he", "fa", "ur"]);

export function isLocale(v: unknown): v is Locale {
  return typeof v === "string" && (LOCALES as readonly string[]).includes(v);
}

/** Best supported locale for a requested tag: exact match, then language ("es-MX" → "es"), else English. */
export function matchLocale(requested: string | null | undefined): Locale {
  if (!requested) return DEFAULT_LOCALE;
  const tag = requested.trim();
  if (isLocale(tag)) return tag;
  const lower = tag.toLowerCase();
  const exact = LOCALES.find((l) => l.toLowerCase() === lower);
  if (exact) return exact;
  const lang = lower.split(/[-_]/)[0];
  return LOCALES.find((l) => l === lang) ?? DEFAULT_LOCALE;
}

/** Parses an Accept-Language header and returns the best supported locale. */
export function matchAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const ranked = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params.find((p) => p.trim().startsWith("q="));
      return { tag: tag.trim(), q: q ? Number(q.trim().slice(2)) || 0 : 1 };
    })
    .filter((x) => x.tag && x.tag !== "*")
    .sort((a, b) => b.q - a.q);
  for (const { tag } of ranked) {
    const m = matchLocale(tag);
    if (m !== DEFAULT_LOCALE || tag.toLowerCase().startsWith("en")) return m;
  }
  return DEFAULT_LOCALE;
}

export type Direction = "ltr" | "rtl";

export function localeDir(locale: string): Direction {
  if (locale === "ar-XB") return "rtl";
  return RTL_LANGS.has(locale.split("-")[0].toLowerCase()) ? "rtl" : "ltr";
}

/** The BCP 47 tag to put in <html lang> (pseudo-locales report their base language). */
export function htmlLang(locale: Locale): string {
  if (locale === "en-XA") return "en";
  if (locale === "ar-XB") return "ar";
  return locale;
}

/** Script family that needs a Noto fallback face (loaded only for these locales). */
export type ScriptFont = "arabic" | "hebrew" | "devanagari" | "sc" | "jp" | "kr";
export function scriptFont(locale: string): ScriptFont | null {
  const lang = locale.split("-")[0];
  if (locale === "ar-XB") return null; // English glyphs
  switch (lang) {
    case "ar":
    case "fa":
    case "ur":
      return "arabic";
    case "he":
      return "hebrew";
    case "hi":
    case "mr":
    case "ne":
      return "devanagari";
    case "zh":
      return "sc";
    case "ja":
      return "jp";
    case "ko":
      return "kr";
    default:
      return null;
  }
}

/** Native names for the language picker. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  pt: "Português",
  tr: "Türkçe",
  ar: "العربية",
  he: "עברית",
  hi: "हिन्दी",
  zh: "中文",
  ja: "日本語",
  ko: "한국어",
  vi: "Tiếng Việt",
  "en-XA": "Pseudo (accented)",
  "ar-XB": "Pseudo (right-to-left)",
};
