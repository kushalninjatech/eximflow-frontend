import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { CargoTab } from "@/components/shipments/tabs/cargo-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/cargo">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipments");
  return { title: `${normaliseRef(id)} · ${t("record.tabs.cargo")}` };
}

export default function Page() {
  return <CargoTab />;
}
