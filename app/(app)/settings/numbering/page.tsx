import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { NumberingScreen } from "@/components/settings/numbering/numbering-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.numbering.label") };
}

export default function Page() {
  return <NumberingScreen />;
}
