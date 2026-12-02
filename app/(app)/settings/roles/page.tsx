import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { RolesScreen } from "@/components/settings/roles/roles-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.roles.label") };
}

export default function Page() {
  return <RolesScreen />;
}
