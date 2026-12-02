import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { MoneyTab } from "@/components/shipments/tabs/money-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/money">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.money")}` };
}

export default function Page() {
  return <MoneyTab />;
}
