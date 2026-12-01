"use client";

import { themeScript } from "./config";

/**
 * The no-flash theme script. A client component so that, on the client, React renders it as inert
 * `text/plain` (no "script tag while rendering" warning); the server-rendered copy runs during parsing.
 * See node_modules/next/dist/docs/01-app/02-guides/preventing-flash-before-hydration.md.
 */
export function ThemeScript() {
  return <script type={typeof window === "undefined" ? "text/javascript" : "text/plain"} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: themeScript }} />;
}
