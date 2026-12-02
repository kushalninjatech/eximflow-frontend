/** The adapter the hooks call: http or mock per call (`getApiMode()`). Importing it registers live-update rules. */
import { getApiMode } from "@/lib/api/core/config";
import type { PortalsApi } from "./api";
import { httpPortalsApi } from "./http";
import { registerPortalsStream } from "./keys";
import { mockPortalsApi } from "./mock/adapter";

registerPortalsStream();

type AnyMethod = (...args: unknown[]) => unknown;

export const portalsApi = Object.fromEntries(
  Object.keys(mockPortalsApi).map((name) => [name, (...args: unknown[]) => ((getApiMode() === "http" ? httpPortalsApi : mockPortalsApi)[name as keyof PortalsApi] as AnyMethod)(...args)]),
) as unknown as PortalsApi;
