import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { SecurityScreen } from "@/components/settings/security/security-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.security.label") };
}

export default function Page() {
  return <SecurityScreen />;
}
