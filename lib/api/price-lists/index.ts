/**
 * Price lists (PRL-01…PRL-04) and the price lookup a quotation line uses (QUO-02). Screens use ./hooks.
 * Depends on the products domain (products, packings, unit conversion, exact decimals).
 */
import { getApiMode } from "@/lib/api/core/config";
import { defineMockOp, opKey } from "@/lib/api/core/ops";
import { versionFrom } from "@/lib/api/products/mock-kit";
import type { PriceListsApi } from "./api";
import { httpPriceListsApi } from "./http";
import { mockPriceListsApi as m } from "./mock";
import type { PriceListQuery, PriceLookupQuery } from "./types";

export type * from "./types";
export type * from "./api";
export * from "./logic";
export { httpPriceListsApi } from "./http";
export { mockPriceListsApi, resetPriceListsMock, mockPriceLists } from "./mock";

export function priceListsApi(): PriceListsApi {
  return getApiMode() === "http" ? httpPriceListsApi : m;
}

let registered = false;
/** Serve the operationIds from the mock in mock mode (generic callOp / useOp callers, e.g. the quotation editor). */
export function registerPriceListMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("list_price_lists", ({ query }) => m.list(query ?? {}));
  defineMockOp("get_price_list", ({ path }) => m.get(path!.price_list_id));
  defineMockOp("create_price_list", ({ body }) => m.create(body!));
  defineMockOp("update_price_list", ({ path, body, ifMatch }) => m.update(path!.price_list_id, body!, versionFrom(ifMatch)));
  defineMockOp("put_price_list_lines", ({ path, body, ifMatch }) => m.saveLines(path!.price_list_id, body!, versionFrom(ifMatch)));
  defineMockOp("bulk_update_price_list", ({ path, body, ifMatch }) => m.bulkUpdate(path!.price_list_id, body!, body!.preview ? null : versionFrom(ifMatch)));
  defineMockOp("clone_price_list", ({ path, body }) => m.clone(path!.price_list_id, body!));
  defineMockOp("delete_price_list", async ({ path, ifMatch }) => void (await m.archive(path!.price_list_id, versionFrom(ifMatch))));
  defineMockOp("restore_price_list", ({ path }) => m.restore(path!.price_list_id));
  defineMockOp("lookup_price", ({ query }) => m.lookup(query!));
}
registerPriceListMockOps();

export const priceListKeys = {
  all: ["price-lists"] as const,
  list: (q: PriceListQuery = {}) => [...opKey("list_price_lists", { query: q }), "infinite"] as const,
  detail: (id: string) => opKey("get_price_list", { path: { price_list_id: id } }),
  lookup: (q: PriceLookupQuery) => opKey("lookup_price", { query: q }),
};

/** Stream events → prefixes to invalidate. F0-STANDIN: register with lib/api/stream once it has a registry. */
export const PRICE_LIST_STREAM_INVALIDATIONS: Record<string, readonly (readonly unknown[])[]> = {
  "price_list.created": [priceListKeys.all],
  "price_list.updated": [priceListKeys.all],
  "price_list.lines_saved": [priceListKeys.all],
  "price_list.bulk_updated": [priceListKeys.all],
  "price_list.archived": [priceListKeys.all],
  "price_list.restored": [priceListKeys.all],
  // A product or packing change renames lines and can change lookups.
  "product.updated": [priceListKeys.all],
  "product.archived": [priceListKeys.all],
};
