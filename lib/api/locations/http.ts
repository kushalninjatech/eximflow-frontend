import { request } from "@/lib/api/core/http";
import type { Location, LocationsApi } from "./api";

type Page = { items: Location[]; next_cursor: string | null };

export const locationsHttp: LocationsApi = {
  // MOCK: GET /locations not in openapi.json (SET-05 is P1, API_PLAN §2)
  list: (query) => request<Page>("/locations", { query }),
  // MOCK: POST /locations not in openapi.json
  create: (body, opts) => request<Location>("/locations", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /locations/{id} not in openapi.json
  update: (id, body, ifMatch) => request<Location>(`/locations/${encodeURIComponent(id)}`, { method: "PATCH", body, ifMatch }),
  // MOCK: DELETE /locations/{id} not in openapi.json
  archive: async (id, ifMatch) => {
    await request<void>(`/locations/${encodeURIComponent(id)}`, { method: "DELETE", ifMatch });
  },
};
