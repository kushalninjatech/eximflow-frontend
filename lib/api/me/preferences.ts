"use client";

import { useCallback } from "react";
import { useLocale, useSetLocale } from "@/lib/i18n/provider";
import type { Locale } from "@/lib/i18n/config";
import { getLocaleContext } from "@/lib/locale-context";
import { useTheme } from "@/lib/theme/provider";
import type { Density, ThemePreference } from "@/lib/theme/config";
import { useMe, useUpdateMe } from "./index";

export interface Preferences {
  theme: ThemePreference;
  density: Density;
  /** UI language. */
  locale: Locale;
  /** The person's own zone, else the workspace's. */
  timeZone: string;
  workspaceTimeZone: string;
  /** BCP 47 tag numbers and dates use (the workspace's). */
  formatLocale: string;
  baseCurrency: string;
}

/**
 * Everything "how should this look for me" in one place (Settings › Profile, the user menu).
 * Theme and density live in this browser (cookies); language and time zone also save to the profile (/me).
 */
export function usePreferences() {
  const { theme, density, setTheme, setDensity } = useTheme();
  const locale = useLocale();
  const setLocaleCookie = useSetLocale();
  const me = useMe();
  const update = useUpdateMe();
  const ctx = getLocaleContext();
  const prefs: Preferences = {
    theme,
    density,
    locale,
    timeZone: me.data?.timezone || me.data?.tenant.timezone || ctx.timeZone,
    workspaceTimeZone: me.data?.tenant.timezone || ctx.workspaceTimeZone || ctx.timeZone,
    formatLocale: me.data?.tenant.locale || ctx.formatLocale,
    baseCurrency: me.data?.tenant.base_currency || ctx.baseCurrency || "USD",
  };
  const setLocale = useCallback(
    (l: Locale) => {
      setLocaleCookie(l);
      if (!l.includes("-X")) update.mutate({ body: { language: l } });
    },
    [setLocaleCookie, update],
  );
  const setTimeZone = useCallback((tz: string | null) => update.mutate({ body: { timezone: tz } }), [update]);
  return { prefs, setTheme, setDensity, setLocale, setTimeZone, saving: update.isPending };
}
