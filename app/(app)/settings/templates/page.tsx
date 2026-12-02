import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { TemplatesScreen } from "@/components/settings/templates/templates-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.templates.label") };
}

export default function Page() {
  return <TemplatesScreen />;
}
