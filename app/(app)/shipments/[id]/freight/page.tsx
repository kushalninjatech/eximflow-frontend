import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { FreightTab } from "@/components/shipments/tabs/freight-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/freight">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.freight")}` };
}

export default function Page() {
  return <FreightTab />;
}
