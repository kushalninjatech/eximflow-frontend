import { notFound } from "next/navigation";
import { SHIPMENT_REF, normaliseRef } from "./ref";

/**
 * Rejects malformed refs here, above this segment's loading.tsx: once the skeleton streams the status is fixed
 * at 200, so the check has to run first for a real 404.
 */
export default async function ShipmentLayout(props: LayoutProps<"/shipments/[id]">) {
  const { id } = await props.params;
  if (!SHIPMENT_REF.test(normaliseRef(id))) notFound();
  return props.children;
}
