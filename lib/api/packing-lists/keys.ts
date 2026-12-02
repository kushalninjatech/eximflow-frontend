import { opKey } from "@/lib/api/core/ops";

export const packingListKey = (shipmentId: string) => opKey("get_packing_list", { path: { shipment_id: shipmentId } });
