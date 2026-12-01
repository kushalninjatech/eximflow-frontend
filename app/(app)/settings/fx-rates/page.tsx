import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { FxRatesScreen } from "@/components/settings/fx-rates/fx-rates-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.fx-rates.label") };
}

export default function Page() {
  return <FxRatesScreen />;
}
