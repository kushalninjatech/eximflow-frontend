/**
 * The adapter screens' hooks call: http or mock, chosen per call from `getApiMode()` (so tests and the dev
 * catalogue can switch with `setApiMode`). Importing it registers the mock behind the generic typed operations.
 */
import { getApiMode } from "@/lib/api/core/config";
import type { PartiesApi } from "./api";
import { httpPartiesApi } from "./http";
import { mockPartiesApi } from "./mock/adapter";
import { registerPartiesMockOps } from "./mock/register";
import { registerPartiesStream } from "./keys";

registerPartiesMockOps();
registerPartiesStream();

function current(): PartiesApi {
  return getApiMode() === "http" ? httpPartiesApi : mockPartiesApi;
}

type AnyMethod = (...args: unknown[]) => unknown;

/** Every method delegates to the adapter for the mode at call time. */
export const partiesApi = Object.fromEntries(
  Object.keys(mockPartiesApi).map((name) => [name, (...args: unknown[]) => (current()[name as keyof PartiesApi] as AnyMethod)(...args)]),
) as unknown as PartiesApi;
