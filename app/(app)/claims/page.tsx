// CLM-01 Claims
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ClaimsScreen } from "@/components/risk/claims/claims-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("risk");
  return { title: t("claims.title") };
}

export default function Page() {
  return <ClaimsScreen />;
}
