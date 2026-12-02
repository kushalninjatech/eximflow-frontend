import { notFound } from "next/navigation";
import { ShipmentRecord } from "@/components/shipments/record/shipment-record";
import { isShipmentKey, normaliseRef } from "./ref";

/**
 * SHP-03 Shipment file: the record frame (header, status tracks, tab bar, rail, dialogs) around every tab.
 * Malformed keys are rejected here, above this segment's loading.tsx, so the 404 is a real one.
 */
export default async function ShipmentLayout(props: LayoutProps<"/shipments/[id]">) {
  const { id } = await props.params;
  if (!isShipmentKey(id)) notFound();
  return <ShipmentRecord routeKey={normaliseRef(id)}>{props.children}</ShipmentRecord>;
}
