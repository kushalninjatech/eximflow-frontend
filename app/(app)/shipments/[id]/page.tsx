import type { Metadata } from "next";
import { ShipmentFileScreen } from "@/components/shipments/shipment-file";
import { normaliseRef } from "./ref";

export async function generateMetadata(props: PageProps<"/shipments/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  return { title: normaliseRef(id) };
}

/** The layout has already rejected malformed refs with a 404. */
export default async function Page(props: PageProps<"/shipments/[id]">) {
  const { id } = await props.params;
  return <ShipmentFileScreen id={normaliseRef(id)} />;
}
