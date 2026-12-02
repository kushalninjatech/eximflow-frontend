/**
 * HTTP adapter for stock. None of these endpoints are in openapi.json yet (API_PLAN §6, P1): every call is MOCK,
 * on the paths the plan names, with the same conventions (cursor pages, If-Match, Idempotency-Key).
 */
import { etagFor } from "@/lib/api/core/etag";
import { request } from "@/lib/api/core/http";
import type { StockApi } from "./api";
import type { GoodsReceipt, Inspection, Lot, LotDetail, Page, StockRow, Warehouse } from "./types";

const enc = encodeURIComponent;

export const httpStockApi: StockApi = {
  // MOCK: GET /warehouses not in openapi.json
  warehouses: (signal) => request<{ items: Warehouse[] }>("/warehouses", { signal }).then((p) => p.items),
  // MOCK: GET /goods-receipts not in openapi.json
  receipts: (query = {}, signal) => request<Page<GoodsReceipt>>("/goods-receipts", { query: { ...query }, signal }),
  // MOCK: GET /goods-receipts/{id} not in openapi.json
  receipt: (id, signal) => request<GoodsReceipt>(`/goods-receipts/${enc(id)}`, { signal }),
  // MOCK: POST /goods-receipts not in openapi.json
  createReceipt: (body, opts) => request<GoodsReceipt>("/goods-receipts", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /goods-receipts/{id} not in openapi.json
  updateReceipt: (id, body, version) => request<GoodsReceipt>(`/goods-receipts/${enc(id)}`, { method: "PATCH", body, ifMatch: etagFor(version) }),
  // MOCK: POST /goods-receipts/{id}/reverse not in openapi.json
  reverseReceipt: (id, reason, version) => request<GoodsReceipt>(`/goods-receipts/${enc(id)}/reverse`, { method: "POST", body: { reason }, ifMatch: etagFor(version), idempotencyKey: false }),
  // MOCK: GET /stock not in openapi.json
  stock: (query = {}, signal) => request<{ items: StockRow[] }>("/stock", { query: { ...query }, signal }).then((p) => p.items),
  // MOCK: GET /lots not in openapi.json
  lots: (query = {}, signal) => request<Page<Lot>>("/lots", { query: { ...query }, signal }),
  // MOCK: GET /lots/{id} not in openapi.json
  lot: (id, signal) => request<LotDetail>(`/lots/${enc(id)}`, { signal }),
  // MOCK: POST /lots not in openapi.json
  createLot: (body, opts) => request<LotDetail>("/lots", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /lots/{id} not in openapi.json
  updateLot: (id, body, version) => request<LotDetail>(`/lots/${enc(id)}`, { method: "PATCH", body, ifMatch: etagFor(version) }),
  // MOCK: POST /lots/{id}/allocations not in openapi.json
  allocate: (lotId, body, opts) => request<LotDetail>(`/lots/${enc(lotId)}/allocations`, { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: DELETE /lots/{id}/allocations/{alloc_id} not in openapi.json
  deallocate: (lotId, allocationId) => request<LotDetail>(`/lots/${enc(lotId)}/allocations/${enc(allocationId)}`, { method: "DELETE" }),
  // MOCK: GET /inspections not in openapi.json
  inspections: (query = {}, signal) => request<{ items: Inspection[] }>("/inspections", { query: { ...query }, signal }).then((p) => p.items),
  // MOCK: POST /inspections not in openapi.json
  createInspection: (body, opts) => request<Inspection>("/inspections", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
};
