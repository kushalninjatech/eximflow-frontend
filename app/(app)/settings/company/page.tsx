import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { CompanyScreen } from "@/components/settings/company/company-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("settings");
  return { title: t("sections.company.label") };
}

export default function Page() {
  return <CompanyScreen />;
}
