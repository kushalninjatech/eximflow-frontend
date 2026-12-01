/** The containers adapter (http or mock per call). Importing it registers the mock behind the typed operations. */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { httpContainersApi, type ContainersApi } from "./api";
import { mockContainersApi, registerContainerMocks } from "./mock";

registerContainerMocks();

export const containersApi: ContainersApi = byMode(httpContainersApi, mockContainersApi);
