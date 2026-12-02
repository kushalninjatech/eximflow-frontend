import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { IntegrationsScreen } from "@/components/integrations/integrations-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.integrations.label") };
}

export default function Page() {
  return <IntegrationsScreen />;
}
