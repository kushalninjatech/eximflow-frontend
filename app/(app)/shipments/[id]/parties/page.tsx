import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PartiesTab } from "@/components/shipments/tabs/parties-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/parties">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.parties")}` };
}

export default function Page() {
  return <PartiesTab />;
}
