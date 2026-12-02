/** Query keys for memory: `["memory"]` (the operations' domain), shared with the parties module's facts tab. */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { MemoryFilters } from "./types";

export const memoryKeys = {
  all: ["memory"] as const,
  lists: () => ["memory", "list"] as const,
  list: (filters: MemoryFilters) => ["memory", "list", filters] as const,
  detail: (id: string) => ["memory", "detail", id] as const,
};

let registered = false;

export function registerMemoryStream(): void {
  if (registered) return;
  registered = true;
  registerStreamInvalidation("memory.", () => [memoryKeys.all]);
}
