import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { CountryPacksScreen } from "@/components/settings/country-packs/country-packs-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.country-packs.label") };
}

export default function Page() {
  return <CountryPacksScreen />;
}
