import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { MessagesTab } from "@/components/shipments/tabs/messages-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/messages">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.messages")}` };
}

export default function Page() {
  return <MessagesTab />;
}
