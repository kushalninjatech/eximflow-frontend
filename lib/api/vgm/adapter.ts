/** The VGM adapter (http or mock per call). Importing it registers the mock behind `declare_vgm`. */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { registerShipmentOpsStream } from "@/lib/api/shipment-ops/stream";
import { httpVgmApi, type VgmApi } from "./api";
import { mockVgmApi, registerVgmMocks } from "./mock";

registerShipmentOpsStream();

registerVgmMocks();

export const vgmApi: VgmApi = byMode(httpVgmApi, mockVgmApi);
