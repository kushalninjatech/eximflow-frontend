/** The packing-list adapter (http or mock per call). Importing it registers the mock behind the typed operations. */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { registerShipmentOpsStream } from "@/lib/api/shipment-ops/stream";
import { httpPackingListsApi, type PackingListsApi } from "./api";
import { mockPackingListsApi, registerPackingListMocks } from "./mock";

registerShipmentOpsStream();

registerPackingListMocks();

export const packingListsApi: PackingListsApi = byMode(httpPackingListsApi, mockPackingListsApi);
