import { api } from "@/lib/api/core/typed";
import type { MemoryApi } from "./api";

const note = (n?: string | null) => (n && n.trim() ? { note: n.trim() } : {});

export const httpMemoryApi: MemoryApi = {
  list: (filters = {}, opts = {}) =>
    api.get("/memory", {
      query: { status: filters.status ?? undefined, scope: filters.scope ?? undefined, scope_id: filters.scope_id ?? undefined, needs_review: filters.needs_review ?? undefined, cursor: opts.cursor, limit: opts.limit },
      signal: opts.signal,
    }),
  get: (id, opts = {}) => api.get("/memory/{memory_id}", { path: { memory_id: id }, signal: opts.signal }),
  confirm: (id, n) => api.post("/memory/{memory_id}/confirm", { path: { memory_id: id }, body: note(n) }),
  reject: (id, n) => api.post("/memory/{memory_id}/reject", { path: { memory_id: id }, body: note(n) }),
};
