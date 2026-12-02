import { notFound } from "next/navigation";
import { isShipmentKey } from "@/app/(app)/shipments/[id]/ref";

/**
 * Focus screens of a shipment (packing list, SI, DG declaration, consistency): a key that is neither a reference
 * (EXP-0418) nor an id (subject links, the API's own links) is a 404 before anything renders. Same rule as the
 * shipment record's layout.
 */
export default async function ShipmentFocusLayout(props: LayoutProps<"/shipments/[id]">) {
  const { id } = await props.params;
  if (!isShipmentKey(id)) notFound();
  return props.children;
}
