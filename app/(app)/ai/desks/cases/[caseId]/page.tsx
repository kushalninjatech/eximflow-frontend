import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { CaseScreen } from "@/components/ai-ops/desks/case-screen";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT("ai");
  return { title: t("desks.caseTitle") };
}

/** AI-11 Desk case view: a desk's plan over one record. */
export default async function Page(props: PageProps<"/ai/desks/cases/[caseId]">) {
  const { caseId } = await props.params;
  return <CaseScreen id={decodeURIComponent(caseId)} />;
}
