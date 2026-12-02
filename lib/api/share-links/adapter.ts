/** The adapter the hooks call: http or mock per call (`getApiMode()`). Importing it registers live-update rules. */
import { getApiMode } from "@/lib/api/core/config";
import type { ShareLinksApi } from "./api";
import { httpShareLinksApi } from "./http";
import { registerShareLinksStream } from "./keys";
import { mockShareLinksApi } from "./mock/adapter";

registerShareLinksStream();

type AnyMethod = (...args: unknown[]) => unknown;

export const shareLinksApi = Object.fromEntries(
  Object.keys(mockShareLinksApi).map((name) => [name, (...args: unknown[]) => ((getApiMode() === "http" ? httpShareLinksApi : mockShareLinksApi)[name as keyof ShareLinksApi] as AnyMethod)(...args)]),
) as unknown as ShareLinksApi;
