import { request } from "@/lib/api/core/http";
import type { MasterEntry, MasterListsApi } from "./api";

type Page = { items: MasterEntry[]; next_cursor: string | null };
const base = (kind: string) => `/master-lists/${encodeURIComponent(kind)}`;

/** Custom list entries (SET-10, P1). The standard lists are the typed `/reference/*` operations in `lib/api/reference`. */
export const masterListsHttp: MasterListsApi = {
  // MOCK: GET /master-lists/{kind} not in openapi.json (SET-10 is P1, API_PLAN §2)
  list: (kind, query) => request<Page>(base(kind), { query: { ...query, limit: 200 } }),
  // MOCK: POST /master-lists/{kind} not in openapi.json
  create: (kind, body, opts) => request<MasterEntry>(base(kind), { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /master-lists/{kind}/{id} not in openapi.json
  update: (kind, id, body, ifMatch) => request<MasterEntry>(`${base(kind)}/${encodeURIComponent(id)}`, { method: "PATCH", body, ifMatch }),
  // MOCK: DELETE /master-lists/{kind}/{id} not in openapi.json
  archive: async (kind, id, ifMatch) => {
    await request<void>(`${base(kind)}/${encodeURIComponent(id)}`, { method: "DELETE", ifMatch });
  },
  // MOCK: POST /master-lists/{kind}/{id}/restore not in openapi.json
  restore: (kind, id) => request<MasterEntry>(`${base(kind)}/${encodeURIComponent(id)}/restore`, { method: "POST" }),
};
