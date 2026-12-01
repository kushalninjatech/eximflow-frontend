import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Poppins } from "next/font/google";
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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      dir="ltr"
      data-theme="light"
      data-density="comfortable"
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable} ${poppins.variable}`}
    >
      <head>
        {/* Sets theme + density before first paint (no flash). See lib/theme/config.ts. */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
