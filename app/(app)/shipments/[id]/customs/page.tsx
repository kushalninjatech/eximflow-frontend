import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { CustomsTab } from "@/components/shipments/tabs/customs-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/customs">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.customs")}` };
}

export default function Page() {
  return <CustomsTab />;
}
