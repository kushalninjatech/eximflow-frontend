/** The containers adapter (http or mock per call). Importing it registers the mock behind the typed operations. */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { registerShipmentOpsStream } from "@/lib/api/shipment-ops/stream";
import { httpContainersApi, type ContainersApi } from "./api";
import { mockContainersApi, registerContainerMocks } from "./mock";

registerShipmentOpsStream();

registerContainerMocks();

export const containersApi: ContainersApi = byMode(httpContainersApi, mockContainersApi);
