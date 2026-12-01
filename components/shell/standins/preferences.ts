// F0-STANDIN: replace with the theme / density / locale providers from F0 core (lib/theme, lib/i18n) once they land.
// Same <html> contract as core: data-theme (resolved), data-theme-pref, data-density, lang.
"use client";

import { useEffect } from "react";
import { createStore, mergeObject } from "./store";

export type ThemePref = "system" | "light" | "dark";
export type Density = "comfortable" | "compact";

export interface Preferences {
  theme: ThemePref;
  density: Density;
  language: string;
  /** IANA zone, or "auto" for the browser's. */
  timeZone: string;
}

export const DEFAULT_PREFERENCES: Preferences = { theme: "system", density: "comfortable", language: "en", timeZone: "auto" };

export const preferencesStore = createStore<Preferences>("ef.preferences", DEFAULT_PREFERENCES, { merge: mergeObject });

export const usePreferences = () => preferencesStore.use();

export function setPreference<K extends keyof Preferences>(key: K, value: Preferences[K]): void {
  preferencesStore.set((p) => ({ ...p, [key]: value }));
}

/** UI languages offered today. Others arrive with F8; the list shows them as "coming soon". */
export const LANGUAGES = [
  { code: "en", name: "English", available: true },
  { code: "es", name: "Español", available: false },
  { code: "fr", name: "Français", available: false },
  { code: "ar", name: "العربية", available: false },
  { code: "pt", name: "Português", available: false },
  { code: "de", name: "Deutsch", available: false },
] as const;

export function resolveTheme(pref: ThemePref): "light" | "dark" {
  if (pref !== "system") return pref;
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return "UTC";
  }
}

/** Keep <html> attributes in step with the preferences (and the OS theme when "system"). */
export function usePreferencesEffect(): void {
  const prefs = usePreferences();
  useEffect(() => {
    const html = document.documentElement;
    const apply = () => {
      const resolved = resolveTheme(prefs.theme);
      html.dataset.theme = resolved;
      html.dataset.themePref = prefs.theme;
      html.style.colorScheme = resolved;
    };
    apply();
    html.dataset.density = prefs.density;
    html.lang = prefs.language;
    const mq = window.matchMedia?.("(prefers-color-scheme: dark)");
    mq?.addEventListener?.("change", apply);
    return () => mq?.removeEventListener?.("change", apply);
  }, [prefs.theme, prefs.density, prefs.language]);
}
