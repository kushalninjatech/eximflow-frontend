"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, LOCALE_COOKIE, PSEUDO_LOCALES, htmlLang, localeDir, type Direction, type Locale, type Namespace } from "./config";
import { enMessages, setActiveMessages, type Messages } from "./messages";
import { makeTranslator, type T } from "./translator";
import { DEFAULT_LOCALE_CONTEXT, setLocaleContext } from "@/lib/locale-context";

type I18nValue = { locale: Locale; messages: Messages; dir: Direction; timeZone?: string };

const I18nContext = createContext<I18nValue>({ locale: DEFAULT_LOCALE, messages: enMessages, dir: "ltr" });

/**
 * Provides the UI locale and its catalogue to client components. Rendered by app/providers.tsx with the
 * locale the server resolved (cookie → user preference → Accept-Language → English). Without a provider
 * (unit tests) everything reads English, left-to-right.
 */
export function I18nProvider({
  locale,
  messages,
  timeZone,
  formatLocale,
  children,
}: {
  locale: Locale;
  messages: Messages;
  timeZone?: string;
  /** BCP 47 tag for numbers and dates; defaults to the UI locale. */
  formatLocale?: string;
  children: ReactNode;
}) {
  // Keep the module-level locale context (read by lib/format.ts and the request layer) in step.
  // Done during render so the very first formatted value uses it.
  setActiveMessages(messages);
  // English (and its pseudo-locales) keep the workspace's format locale; a translated UI formats dates and
  // numbers in its own language ("2 de diciembre", "1.234,56") unless a format locale is given.
  const format = formatLocale ?? (locale === DEFAULT_LOCALE || PSEUDO_LOCALES.includes(locale) ? DEFAULT_LOCALE_CONTEXT.formatLocale : htmlLang(locale));
  setLocaleContext({ uiLocale: locale, formatLocale: format, ...(timeZone ? { timeZone } : {}) });
  const value = useMemo(() => ({ locale, messages, dir: localeDir(locale), timeZone }), [locale, messages, timeZone]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

/**
 * Translator for one namespace. Keys are type-checked against `messages/en/<namespace>.json`.
 *
 *   const t = useT("shipments");
 *   t("list.title");                       // "Shipments"
 *   t("list.count", { count: 3 });          // ICU plurals
 *   t.rich("help", { b: (c) => <b>{c}</b> });
 */
export function useT<N extends Namespace>(namespace: N): T<N> {
  const { locale, messages, timeZone } = useContext(I18nContext);
  return useMemo(() => makeTranslator(namespace, locale, messages, timeZone), [namespace, locale, messages, timeZone]);
}

/** The current UI locale ("en", "ar", "en-XA"…). */
export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

/** "ltr" or "rtl" for the current locale (use for direction-aware icons and drag directions). */
export function useDir(): Direction {
  return useContext(I18nContext).dir;
}

/**
 * Switches the UI language: writes the locale cookie and re-renders server components so <html lang dir>
 * and catalogues follow. Callers that persist preferences (Settings › Profile) also PATCH /me.
 */
export function useSetLocale(): (locale: Locale) => void {
  const router = useRouter();
  return useCallback(
    (locale: Locale) => {
      document.cookie = `${LOCALE_COOKIE}=${encodeURIComponent(locale)}; path=/; max-age=31536000; SameSite=Lax`;
      document.documentElement.lang = htmlLang(locale);
      document.documentElement.dir = localeDir(locale);
      router.refresh();
    },
    [router],
  );
}
