import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { DocumentsTab } from "@/components/shipments/tabs/documents-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/documents">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.documents")}` };
}

export default function Page() {
  return <DocumentsTab />;
}
