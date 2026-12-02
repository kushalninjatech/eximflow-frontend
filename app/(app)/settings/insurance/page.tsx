// INS-01 Insurance policies
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { InsuranceScreen } from "@/components/risk/insurance/insurance-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("risk");
  return { title: t("insurance.title") };
}

export default function Page() {
  return <InsuranceScreen />;
}
