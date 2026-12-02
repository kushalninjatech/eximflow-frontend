import type { CallOpts, PageOpts } from "@/lib/api/autonomy/shared";
import type { Memory, MemoryFilters, MemoryPage } from "./types";

export interface MemoryApi {
  /** `GET /memory` (list_memory) */
  list(filters?: MemoryFilters, opts?: PageOpts): Promise<MemoryPage>;
  /** `GET /memory/{memory_id}` (get_memory) */
  get(id: string, opts?: CallOpts): Promise<Memory>;
  /** `POST /memory/{memory_id}/confirm` (confirm_memory): only a proposed fact; needs master:write. */
  confirm(id: string, note?: string | null): Promise<Memory>;
  /** `POST /memory/{memory_id}/reject` (reject_memory) */
  reject(id: string, note?: string | null): Promise<Memory>;
}
