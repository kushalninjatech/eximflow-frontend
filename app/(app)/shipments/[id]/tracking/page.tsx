import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { TrackingTab } from "@/components/shipments/tabs/tracking-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/tracking">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.tracking")}` };
}

export default function Page() {
  return <TrackingTab />;
}
