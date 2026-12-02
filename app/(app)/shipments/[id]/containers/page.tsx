import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ContainersPage } from "@/components/shipment-ops/containers-tab";
import { normaliseRef } from "../ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/containers">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipment-ops");
  return { title: `${t("containers.title")} · ${normaliseRef(id)}` };
}

/** SHP-03e Containers and packing tab. The [id] layout has already rejected malformed refs with a 404. */
export default async function Page(props: PageProps<"/shipments/[id]/containers">) {
  const { id } = await props.params;
  return <ContainersPage refId={normaliseRef(id)} />;
}
