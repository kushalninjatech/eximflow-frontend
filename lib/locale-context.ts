/**
 * Who is looking and where: the UI language, the locale numbers and dates are formatted in, and the time zone.
 * Set once by the session (user profile → workspace → defaults) and read by `lib/format.ts` and the request layer
 * (`Accept-Language`). Plain module state so non-React code can use it; React re-renders come from the providers.
 */
export interface LocaleContext {
  /** Catalogue locale, e.g. "en", "en-XA" (pseudo), "ar-XB" (RTL pseudo). */
  uiLocale: string;
  /** BCP 47 locale for Intl formatting, e.g. "en-IN" for an English-speaking user in an Indian workspace. */
  formatLocale: string;
  /** IANA zone, e.g. "Asia/Kolkata". User's own zone if set, else the workspace's. */
  timeZone: string;
  /** The workspace's (tenant's) zone, for "workspace time" next to the user's own. Defaults to timeZone. */
  workspaceTimeZone?: string;
  /** ISO 4217 base currency of the workspace (for base-currency equivalents). */
  baseCurrency?: string;
  /**
   * First day of the week, ISO numbering (1 = Monday … 6 = Saturday, 7 = Sunday). The person's own choice, else
   * the workspace locale's convention (en-US and en-IN Sunday, de-DE Monday, ar-EG Saturday). Unset → from formatLocale.
   */
  firstDayOfWeek?: number;
  /** Month the workspace's fiscal year starts in (1 = January, 4 = April for India, 7 = July for Kenya). */
  fiscalYearStartMonth?: number;
}

/** Before sign-in (and in unit tests): the demo workspace's defaults, so legacy mock screens read the same. */
export const DEFAULT_LOCALE_CONTEXT: LocaleContext = { uiLocale: "en", formatLocale: "en-IN", timeZone: "Asia/Kolkata", workspaceTimeZone: "Asia/Kolkata", baseCurrency: "INR", fiscalYearStartMonth: 4 };

let current: LocaleContext = DEFAULT_LOCALE_CONTEXT;

export function getLocaleContext(): LocaleContext {
  return current;
}

export function setLocaleContext(next: Partial<LocaleContext>): LocaleContext {
  current = { ...current, ...next };
  return current;
}

export function resetLocaleContext(): void {
  current = DEFAULT_LOCALE_CONTEXT;
}
