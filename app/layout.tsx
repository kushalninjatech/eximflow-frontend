import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Poppins } from "next/font/google";
import { Providers } from "./providers";
import "./globals.css";

const geist = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap" });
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
  themeColor: "#f4f4f1",
  colorScheme: "light",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${poppins.variable}`}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
