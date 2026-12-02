import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ComplianceTab } from "@/components/shipments/tabs/compliance-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/compliance">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.compliance")}` };
}

export default function Page() {
  return <ComplianceTab />;
}
