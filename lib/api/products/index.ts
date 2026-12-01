/**
 * Products domain (screen group E: PRD-01…PRD-06). Screens use the hooks (`./hooks`); everything else here is
 * the data layer: the interface, both adapters, pure logic and the exact-decimal helpers.
 *
 *   productsApi()          the adapter for the current mode (NEXT_PUBLIC_API_MODE, default mock)
 *   productKeys            query keys (operationId-based, so `["products"]` invalidates the whole domain)
 *   ./logic                CAS, HS, units, packing, DG checks; guards; view models
 *   ./decimal              exact arithmetic (shared by price lists, purchasing and stock)
 */
import { getApiMode } from "@/lib/api/core/config";
import { opKey } from "@/lib/api/core/ops";
import type { ProductsApi, ProductBoardParams, ProductListParams } from "./api";
import { httpProductsApi } from "./http";
import { mockProductsApi } from "./mock";
import { registerProductMockOps } from "./mock-ops";
import type { PriceHistoryQuery } from "./types";

export type * from "./types";
export type * from "./api";
export * from "./logic";
export { httpProductsApi } from "./http";
export { mockProductsApi, resetProductsMock, registerProductDependents, registerPackingUsers, mockProduct, mockProducts, mockPacking, mockPackingsOf, mockConverter } from "./mock";
export { setMockPermissions } from "./mock-kit";

/** The adapter for the mode in force now (tests and the dev catalogue can switch it with setApiMode). */
export function productsApi(): ProductsApi {
  return getApiMode() === "http" ? httpProductsApi : mockProductsApi;
}

registerProductMockOps();

export const productKeys = {
  all: ["products"] as const,
  list: (q: ProductListParams = {}) => [...opKey("list_products", { query: q }), "infinite"] as const,
  board: (q: ProductBoardParams) => opKey("list_products", { query: q }),
  detail: (id: string) => opKey("get_product", { path: { product_id: id } }),
  classifications: (id: string, date?: string | null) => opKey("list_product_classifications", { path: { product_id: id }, query: { date } }),
  classification: (id: string, country: string, date?: string | null) => opKey("get_product_classification", { path: { product_id: id, country }, query: { date } }),
  dangerousGoods: (id: string) => opKey("get_dangerous_goods", { path: { product_id: id } }),
  units: (id: string) => opKey("get_product_units", { path: { product_id: id } }),
  packings: (id: string, includeArchived = false) => opKey("list_product_packings", { path: { product_id: id }, query: { include_archived: includeArchived || undefined } }),
  packing: (id: string, packingId: string) => opKey("get_product_packing", { path: { product_id: id, packing_id: packingId } }),
  priceHistory: (id: string, q: PriceHistoryQuery = {}) => [...opKey("get_product_price_history", { path: { product_id: id }, query: q }), "infinite"] as const,
  specs: (id: string) => ["products", "specs", id] as const,
  suppliers: (id: string) => ["products", "suppliers", id] as const,
};

/**
 * Live-update events (`GET /stream`) that touch this domain → query-key prefixes to invalidate.
 * F0-STANDIN: register with lib/api/stream's invalidation registry once fe/f0-core ships it.
 */
export const PRODUCT_STREAM_INVALIDATIONS: Record<string, readonly (readonly unknown[])[]> = {
  "product.created": [productKeys.all],
  "product.updated": [productKeys.all],
  "product.archived": [productKeys.all],
  "product.restored": [productKeys.all],
  "product.classified": [productKeys.all],
  "product.packing_added": [productKeys.all],
  "product.packing_updated": [productKeys.all],
  "product.packing_archived": [productKeys.all],
};
