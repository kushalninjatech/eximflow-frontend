// CLM-02 Claim record
import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ClaimScreen } from "@/components/risk/claims/claim-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("risk");
  return { title: t("claims.nounOneTitle") };
}

export default async function Page(props: PageProps<"/claims/[id]">) {
  const { id } = await props.params;
  return <ClaimScreen id={decodeURIComponent(id)} />;
}
