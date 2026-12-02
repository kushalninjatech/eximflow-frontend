/**
 * The adapter screens' hooks call: http or mock, chosen per call from `getApiMode()` (so tests and the dev
 * catalogue can switch with `setApiMode`). Importing it registers the mock behind the generic typed operations
 * and the live-update rules.
 */
import { getApiMode } from "@/lib/api/core/config";
import type { ShipmentsApi } from "./api";
import { httpShipmentsApi } from "./http";
import { registerShipmentsStream } from "./keys";
import { mockShipmentsApi } from "./mock/adapter";
import { registerShipmentsMockOps } from "./mock/register";
// Shipments name their buyers, suppliers, forwarders, brokers and carriers: make sure the parties module's mock
// (same synthetic ids) answers get_party / list_parties even when the person opens a shipment first.
import "@/lib/api/parties/adapter";

registerShipmentsMockOps();
registerShipmentsStream();

function current(): ShipmentsApi {
  return getApiMode() === "http" ? httpShipmentsApi : mockShipmentsApi;
}

type AnyMethod = (...args: unknown[]) => unknown;

/** Every method delegates to the adapter for the mode at call time, and always answers with a promise. */
export const shipmentsApi = Object.fromEntries(
  Object.keys(mockShipmentsApi).map((name) => [
    name,
    (...args: unknown[]) => {
      try {
        return Promise.resolve((current()[name as keyof ShipmentsApi] as AnyMethod)(...args));
      } catch (e) {
        return Promise.reject(e);
      }
    },
  ]),
) as unknown as ShipmentsApi;
