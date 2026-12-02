/** The DG declaration adapter (http or mock per call). */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { registerShipmentOpsStream } from "@/lib/api/shipment-ops/stream";
import { httpDgApi, type DgApi } from "./api";
import { mockDgApi } from "./mock";

registerShipmentOpsStream();

export const dgApi: DgApi = byMode(httpDgApi, mockDgApi);
