/** The adapter the hooks call: http or mock per call (`getApiMode()`). Importing it registers live-update rules. */
import { getApiMode } from "@/lib/api/core/config";
import type { ClaimsApi } from "./api";
import { httpClaimsApi } from "./http";
import { registerClaimsStream } from "./keys";
import { mockClaimsApi } from "./mock/adapter";

registerClaimsStream();

type AnyMethod = (...args: unknown[]) => unknown;

export const claimsApi = Object.fromEntries(
  Object.keys(mockClaimsApi).map((name) => [name, (...args: unknown[]) => ((getApiMode() === "http" ? httpClaimsApi : mockClaimsApi)[name as keyof ClaimsApi] as AnyMethod)(...args)]),
) as unknown as ClaimsApi;
