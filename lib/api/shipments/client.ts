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

registerShipmentsMockOps();
registerShipmentsStream();

function current(): ShipmentsApi {
  return getApiMode() === "http" ? httpShipmentsApi : mockShipmentsApi;
}

type AnyMethod = (...args: unknown[]) => unknown;

/** Every method delegates to the adapter for the mode at call time. */
export const shipmentsApi = Object.fromEntries(
  Object.keys(mockShipmentsApi).map((name) => [name, (...args: unknown[]) => (current()[name as keyof ShipmentsApi] as AnyMethod)(...args)]),
) as unknown as ShipmentsApi;
