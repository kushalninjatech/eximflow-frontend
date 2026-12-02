/** HTTP adapter for price lists: the typed client on the real paths in openapi.json. */
import { etagFor } from "@/lib/api/core/etag";
import { api } from "@/lib/api/core/typed";
import type { PriceListsApi } from "./api";

export const httpPriceListsApi: PriceListsApi = {
  list: (query = {}, signal) => api.get("/price-lists", { query, signal }),
  get: (price_list_id, signal) => api.get("/price-lists/{price_list_id}", { path: { price_list_id }, signal }),
  create: (body, opts) => api.post("/price-lists", { body, idempotencyKey: opts?.idempotencyKey, signal: opts?.signal }),
  update: (price_list_id, body, version) => api.patch("/price-lists/{price_list_id}", { path: { price_list_id }, body, ifMatch: etagFor(version) }),
  saveLines: (price_list_id, body, version) => api.put("/price-lists/{price_list_id}/lines", { path: { price_list_id }, body, ifMatch: etagFor(version) }),
  bulkUpdate: (price_list_id, body, version) =>
    api.post("/price-lists/{price_list_id}/bulk-update", { path: { price_list_id }, body, ifMatch: version === null ? undefined : etagFor(version), idempotencyKey: false }),
  clone: (price_list_id, body, opts) => api.post("/price-lists/{price_list_id}/clone", { path: { price_list_id }, body, idempotencyKey: opts?.idempotencyKey }),
  archive: async (price_list_id, version) => {
    await api.delete("/price-lists/{price_list_id}", { path: { price_list_id }, ifMatch: etagFor(version) });
  },
  restore: (price_list_id) => api.post("/price-lists/{price_list_id}/restore", { path: { price_list_id } }),
  lookup: (query, signal) => api.get("/price-lists/lookup", { query, signal }),
};
