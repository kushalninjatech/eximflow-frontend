/** The shipping-instructions adapter (http or mock per call). Importing it registers the mock behind the typed operations. */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { registerShipmentOpsStream } from "@/lib/api/shipment-ops/stream";
import { httpShippingInstructionsApi, type ShippingInstructionsApi } from "./api";
import { mockShippingInstructionsApi, registerShippingInstructionsMocks } from "./mock";

registerShipmentOpsStream();

registerShippingInstructionsMocks();

export const shippingInstructionsApi: ShippingInstructionsApi = byMode(httpShippingInstructionsApi, mockShippingInstructionsApi);
