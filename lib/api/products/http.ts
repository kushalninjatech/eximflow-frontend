/**
 * HTTP adapter for products: the typed client (`api` from lib/api/core) on the real paths in openapi.json.
 * Versions become If-Match ETags; creates carry an Idempotency-Key.
 */
import { api } from "@/lib/api/core/typed";
import { etagFor } from "@/lib/api/core/etag";
import { isApiError } from "@/lib/api/core/errors";
import { request } from "@/lib/api/core/http";
import type { ProductsApi } from "./api";
import type { ProductBoard, ProductPage, ProductSpec, ProductSupplier } from "./types";

const enc = encodeURIComponent;

export const httpProductsApi: ProductsApi = {
  list: (query = {}, signal) => api.get("/products", { query, signal }) as Promise<ProductPage>,
  board: (query, signal) => api.get("/products", { query, signal }) as Promise<ProductBoard>,
  get: (product_id, signal) => api.get("/products/{product_id}", { path: { product_id }, signal }),
  create: (body, opts) => api.post("/products", { body, idempotencyKey: opts?.idempotencyKey, signal: opts?.signal }),
  update: (product_id, body, version) => api.patch("/products/{product_id}", { path: { product_id }, body, ifMatch: etagFor(version) }),
  archive: async (product_id, version) => {
    await api.delete("/products/{product_id}", { path: { product_id }, ifMatch: etagFor(version) });
  },
  restore: (product_id) => api.post("/products/{product_id}/restore", { path: { product_id } }),
  duplicate: (product_id, body, opts) => api.post("/products/{product_id}/duplicate", { path: { product_id }, body, idempotencyKey: opts?.idempotencyKey }),

  classifications: (product_id, date, signal) => api.get("/products/{product_id}/classifications", { path: { product_id }, query: { date }, signal }),
  classification: (product_id, country, date, signal) => api.get("/products/{product_id}/classifications/{country}", { path: { product_id, country }, query: { date }, signal }),
  saveClassification: (product_id, country, body, version) =>
    api.put("/products/{product_id}/classifications/{country}", { path: { product_id, country }, body, ifMatch: version === null ? undefined : etagFor(version) }),

  dangerousGoods: async (product_id, signal) => {
    try {
      return await api.get("/products/{product_id}/dangerous-goods", { path: { product_id }, signal });
    } catch (err) {
      // 404 = the product has no DG details yet; the tab shows an empty form, not an error.
      if (isApiError(err, "not_found")) return null;
      throw err;
    }
  },
  saveDangerousGoods: (product_id, body) => api.put("/products/{product_id}/dangerous-goods", { path: { product_id }, body }),

  units: (product_id, signal) => api.get("/products/{product_id}/units", { path: { product_id }, signal }),
  saveUnits: (product_id, body, version) => api.put("/products/{product_id}/units", { path: { product_id }, body, ifMatch: etagFor(version) }),

  packings: (product_id, include_archived, signal) => api.get("/products/{product_id}/packings", { path: { product_id }, query: { include_archived }, signal }),
  packing: (product_id, packing_id, signal) => api.get("/products/{product_id}/packings/{packing_id}", { path: { product_id, packing_id }, signal }),
  createPacking: (product_id, body, opts) => api.post("/products/{product_id}/packings", { path: { product_id }, body, idempotencyKey: opts?.idempotencyKey }),
  updatePacking: (product_id, packing_id, body, version) =>
    api.patch("/products/{product_id}/packings/{packing_id}", { path: { product_id, packing_id }, body, ifMatch: etagFor(version) }),
  archivePacking: async (product_id, packing_id, version) => {
    await api.delete("/products/{product_id}/packings/{packing_id}", { path: { product_id, packing_id }, ifMatch: etagFor(version) });
  },

  priceHistory: (product_id, query = {}, signal) => api.get("/products/{product_id}/price-history", { path: { product_id }, query, signal }),

  // MOCK: GET /products/{product_id}/specs not in openapi.json
  specs: (id, signal) => request<ProductSpec[]>(`/products/${enc(id)}/specs`, { signal }),
  // MOCK: POST /products/{product_id}/specs not in openapi.json
  createSpec: (id, body, opts) => request<ProductSpec>(`/products/${enc(id)}/specs`, { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /products/{product_id}/specs/{spec_id} not in openapi.json
  updateSpec: (id, specId, body, version) => request<ProductSpec>(`/products/${enc(id)}/specs/${enc(specId)}`, { method: "PATCH", body, ifMatch: etagFor(version) }),
  // MOCK: DELETE /products/{product_id}/specs/{spec_id} not in openapi.json
  deleteSpec: async (id, specId, version) => {
    await request<void>(`/products/${enc(id)}/specs/${enc(specId)}`, { method: "DELETE", ifMatch: etagFor(version) });
  },
  // MOCK: GET /products/{product_id}/suppliers not in openapi.json
  suppliers: (id, signal) => request<ProductSupplier[]>(`/products/${enc(id)}/suppliers`, { signal }),
  // MOCK: POST /products/{product_id}/suppliers not in openapi.json
  addSupplier: (id, body, opts) => request<ProductSupplier>(`/products/${enc(id)}/suppliers`, { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /products/{product_id}/suppliers/{link_id} not in openapi.json
  updateSupplier: (id, linkId, body, version) => request<ProductSupplier>(`/products/${enc(id)}/suppliers/${enc(linkId)}`, { method: "PATCH", body, ifMatch: etagFor(version) }),
  // MOCK: DELETE /products/{product_id}/suppliers/{link_id} not in openapi.json
  removeSupplier: async (id, linkId, version) => {
    await request<void>(`/products/${enc(id)}/suppliers/${enc(linkId)}`, { method: "DELETE", ifMatch: etagFor(version) });
  },
};
