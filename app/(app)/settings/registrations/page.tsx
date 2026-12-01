import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { RegistrationsScreen } from "@/components/settings/registrations/registrations-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.registrations.label") };
}

export default function Page() {
  return <RegistrationsScreen />;
}
