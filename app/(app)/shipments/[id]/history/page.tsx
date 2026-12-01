import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { HistoryTab } from "@/components/shipments/tabs/history-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/history">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.history")}` };
}

export default function Page() {
  return <HistoryTab />;
}
