"use client";

import { createContext, useCallback, useContext, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  DENSITY_COOKIE,
  THEME_COLOR,
  THEME_COOKIE,
  isDensity,
  isThemePreference,
  readCookie,
  resolveTheme,
  writeCookie,
  type Density,
  type ResolvedTheme,
  type ThemePreference,
} from "./config";

type ThemeContextValue = {
  /** The user's choice: system, light or dark. */
  theme: ThemePreference;
  /** What is showing now. */
  resolvedTheme: ResolvedTheme;
  density: Density;
  setTheme: (t: ThemePreference) => void;
  setDensity: (d: Density) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

const DARK_QUERY = "(prefers-color-scheme: dark)";

function systemDark(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(DARK_QUERY).matches;
}

/** Applies a theme to <html>. `animate` cross-fades colours for 240 ms (skipped on first apply). */
export function applyTheme(pref: ThemePreference, density: Density, animate = false): ResolvedTheme {
  const resolved = resolveTheme(pref, systemDark());
  if (typeof document === "undefined") return resolved;
  const root = document.documentElement;
  if (animate && !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    root.setAttribute("data-theme-switching", "");
    window.setTimeout(() => root.removeAttribute("data-theme-switching"), 260);
  }
  root.setAttribute("data-theme", resolved);
  root.setAttribute("data-theme-pref", pref);
  root.setAttribute("data-density", density);
  root.style.colorScheme = resolved;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
  if (meta) meta.content = THEME_COLOR[resolved];
  return resolved;
}

function subscribeOs(cb: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {};
  const mq = window.matchMedia(DARK_QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function initialTheme(): ThemePreference {
  if (typeof document === "undefined") return "system";
  const fromDom = document.documentElement.getAttribute("data-theme-pref");
  if (isThemePreference(fromDom)) return fromDom;
  const c = readCookie(THEME_COOKIE);
  return isThemePreference(c) ? c : "system";
}

function initialDensity(): Density {
  if (typeof document === "undefined") return "comfortable";
  const c = readCookie(DENSITY_COOKIE);
  return isDensity(c) ? c : "comfortable";
}

/**
 * Theme + density state. The head script (themeScript) has already set the attributes before
 * paint; this provider keeps them in sync, follows the OS when the preference is "system", and
 * persists changes to cookies (and, via onChange, to the user's /me preferences).
 */
export function ThemeProvider({
  children,
  onChange,
  initialTheme: serverTheme,
  initialDensity: serverDensity,
}: {
  children: ReactNode;
  onChange?: (change: { theme?: ThemePreference; density?: Density }) => void;
  /** The preference the server read from cookies (keeps the first render identical on both sides). */
  initialTheme?: ThemePreference;
  initialDensity?: Density;
}) {
  const [theme, setThemeState] = useState<ThemePreference>(() => serverTheme ?? initialTheme());
  const [density, setDensityState] = useState<Density>(() => serverDensity ?? initialDensity());
  const osDark = useSyncExternalStore(subscribeOs, systemDark, () => false);
  const resolvedTheme = resolveTheme(theme, osDark);

  // Re-apply before paint: React's dev remount resets <html> attributes, and the OS may flip.
  useLayoutEffect(() => {
    applyTheme(theme, density);
  }, [theme, density, osDark]);

  const setTheme = useCallback(
    (t: ThemePreference) => {
      writeCookie(THEME_COOKIE, t);
      applyTheme(t, density, true);
      setThemeState(t);
      onChange?.({ theme: t });
    },
    [density, onChange],
  );

  const setDensity = useCallback(
    (d: Density) => {
      writeCookie(DENSITY_COOKIE, d);
      setDensityState(d);
      onChange?.({ density: d });
    },
    [onChange],
  );

  const value = useMemo(() => ({ theme, resolvedTheme, density, setTheme, setDensity }), [theme, resolvedTheme, density, setTheme, setDensity]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

const fallback: ThemeContextValue = {
  theme: "system",
  resolvedTheme: "light",
  density: "comfortable",
  setTheme: () => {},
  setDensity: () => {},
};

/** Current theme and density with setters. Works without a provider (tests): light, comfortable. */
export function useTheme(): ThemeContextValue {
  return useContext(ThemeContext) ?? fallback;
}
