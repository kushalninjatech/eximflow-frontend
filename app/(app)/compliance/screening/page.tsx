// SCR-01 Screening log
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ScreeningScreen } from "@/components/risk/screening/screening-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("risk");
  return { title: t("screening.title") };
}

export default function Page() {
  return <ScreeningScreen />;
}
