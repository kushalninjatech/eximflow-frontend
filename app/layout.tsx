import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Poppins } from "next/font/google";
import { htmlLang, localeDir, scriptFont } from "@/lib/i18n/config";
import { scriptFontClass } from "@/lib/i18n/fonts";
import { getLocale, loadMessages } from "@/lib/i18n/server";
import { themeScript, THEME_COLOR } from "@/lib/theme/config";
import { Providers } from "./providers";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin", "latin-ext"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });
const poppins = Poppins({ variable: "--font-poppins", subsets: ["latin"], weight: "600", display: "swap", preload: false });

export const metadata: Metadata = {
  title: { default: "EximFlow", template: "%s · EximFlow" },
  description: "Run your trade back office with AI, with a person approving anything that leaves the company.",
  applicationName: "EximFlow",
  robots: { index: false, follow: false },
  icons: { icon: "/brand/eximflow-mark.png" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
  colorScheme: "light dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const locale = await getLocale();
  const messages = await loadMessages(locale);
  const fonts = [geist.variable, geistMono.variable, poppins.variable, scriptFontClass(scriptFont(locale))].filter(Boolean).join(" ");
  return (
    <html lang={htmlLang(locale)} dir={localeDir(locale)} data-theme="light" data-density="comfortable" suppressHydrationWarning className={fonts}>
      <head>
        {/* Sets theme + density before first paint (no flash). See lib/theme/config.ts. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers locale={locale} messages={locale === "en" ? undefined : messages}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
