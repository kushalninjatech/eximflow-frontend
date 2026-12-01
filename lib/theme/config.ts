/** Theme and density preferences (plan §3.2, §1 "Dense but readable"). Shared by the head script and the provider. */

export const THEMES = ["system", "light", "dark"] as const;
export type ThemePreference = (typeof THEMES)[number];
export type ResolvedTheme = "light" | "dark";

export const DENSITIES = ["comfortable", "compact"] as const;
export type Density = (typeof DENSITIES)[number];

export const THEME_COOKIE = "ef_theme";
export const DENSITY_COOKIE = "ef_density";
const YEAR = 60 * 60 * 24 * 365;

export function isThemePreference(v: unknown): v is ThemePreference {
  return typeof v === "string" && (THEMES as readonly string[]).includes(v);
}
export function isDensity(v: unknown): v is Density {
  return typeof v === "string" && (DENSITIES as readonly string[]).includes(v);
}

export function resolveTheme(pref: ThemePreference, systemDark: boolean): ResolvedTheme {
  if (pref === "system") return systemDark ? "dark" : "light";
  return pref;
}

/** Background colours for <meta name="theme-color"> per resolved theme. */
export const THEME_COLOR: Record<ResolvedTheme, string> = { light: "#f4f4f1", dark: "#0f1520" };

export function readCookie(name: string, cookie = typeof document === "undefined" ? "" : document.cookie): string | null {
  const m = cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

export function writeCookie(name: string, value: string): void {
  if (typeof document === "undefined") return;
  document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; SameSite=Lax`;
}

/**
 * Runs synchronously in <head> before first paint: reads the cookies, resolves "system"
 * against prefers-color-scheme and sets data-theme / data-theme-pref / data-density on <html>.
 * Kept dependency-free and tiny; mirrored by applyTheme() in the provider.
 */
export const themeScript = `(function(){try{var d=document.documentElement,c=document.cookie;function g(n){var m=c.match(new RegExp("(?:^|; )"+n+"=([^;]*)"));return m?decodeURIComponent(m[1]):null}var p=g("${THEME_COOKIE}");if(p!=="light"&&p!=="dark")p="system";var r=p==="system"?(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):p;d.setAttribute("data-theme",r);d.setAttribute("data-theme-pref",p);d.style.colorScheme=r;var n=g("${DENSITY_COOKIE}");d.setAttribute("data-density",n==="compact"?"compact":"comfortable")}catch(e){}})()`;
