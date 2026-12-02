import type { Metadata } from "next";
import { getT } from "@/lib/i18n/server";
import { ShippingInstructionsScreen } from "@/components/shipment-ops/si-screen";
import { normaliseRef } from "@/app/(app)/shipments/[id]/ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]/si">): Promise<Metadata> {
  const { id } = await props.params;
  const t = await getT("shipment-ops");
  return { title: `${t("si.title")} · ${normaliseRef(id)}` };
}

/** SHP-13 Shipping instructions (focus layout). */
export default async function Page(props: PageProps<"/shipments/[id]/si">) {
  const { id } = await props.params;
  return <ShippingInstructionsScreen refId={normaliseRef(id)} />;
}
