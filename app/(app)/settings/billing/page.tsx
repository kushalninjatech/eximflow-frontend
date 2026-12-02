import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { BillingScreen } from "@/components/settings/billing/billing-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.billing.label") };
}

export default function Page() {
  return <BillingScreen />;
}
