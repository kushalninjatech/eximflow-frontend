import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PlanTab } from "@/components/shipments/tabs/plan-tab";
import { normaliseRef } from "./ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.plan")}` };
}

export default function Page() {
  return <PlanTab />;
}
