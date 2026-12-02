import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { AuditScreen } from "@/components/settings/audit/audit-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.audit.label") };
}

export default function Page() {
  return <AuditScreen />;
}
