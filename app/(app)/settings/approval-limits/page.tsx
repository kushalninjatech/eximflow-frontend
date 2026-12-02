import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ApprovalLimitsScreen } from "@/components/settings/approval-limits/approval-limits-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.approval-limits.label") };
}

export default function Page() {
  return <ApprovalLimitsScreen />;
}
