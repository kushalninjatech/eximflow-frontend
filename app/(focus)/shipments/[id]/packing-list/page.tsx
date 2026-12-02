import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { PackingListScreen } from "@/components/shipment-ops/packing-list-screen";
import { normaliseRef } from "@/app/(app)/shipments/[id]/ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/packing-list">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipment-ops");
  return { title: `${t("packingList.title")} · ${normaliseRef(id)}` };
}

/** SHP-11 Packing list builder (focus layout). */
export default async function Page(props: PageProps<"/shipments/[id]/packing-list">) {
  const { id } = await props.params;
  return <PackingListScreen refId={normaliseRef(id)} />;
}
