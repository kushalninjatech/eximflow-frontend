import { notFound } from "next/navigation";
import { SHIPMENT_REF, normaliseRef } from "@/app/(app)/shipments/[id]/ref";

/** Focus screens of a shipment (packing list, SI, DG declaration): malformed refs are a 404 before anything renders. */
export default async function ShipmentFocusLayout(props: LayoutProps<"/shipments/[id]">) {
  const { id } = await props.params;
  if (!SHIPMENT_REF.test(normaliseRef(id))) notFound();
  return props.children;
}
