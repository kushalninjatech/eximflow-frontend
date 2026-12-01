/**
 * Stock (GRN-01, STK-01…03, QC-01, QC-02): goods receipts, lots, allocations, inspections and CoA results.
 * Every endpoint is MOCK (P1, not in openapi.json). Screens use ./hooks.
 */
import { getApiMode } from "@/lib/api/core/config";
import type { StockApi } from "./api";
import { httpStockApi } from "./http";
import { mockStockApi } from "./mock";
import type { LotQuery, ReceiptQuery, StockQuery } from "./types";

export type * from "./types";
export type * from "./api";
export * from "./logic";
export { httpStockApi } from "./http";
export { mockStockApi, resetStockMock } from "./mock";

export function stockApi(): StockApi {
  return getApiMode() === "http" ? httpStockApi : mockStockApi;
}

export const stockKeys = {
  all: ["stock"] as const,
  warehouses: ["stock", "warehouses"] as const,
  receipts: (q: ReceiptQuery = {}) => ["stock", "receipts", q] as const,
  receipt: (id: string) => ["stock", "receipt", id] as const,
  summary: (q: StockQuery = {}) => ["stock", "summary", q] as const,
  lots: (q: LotQuery = {}) => ["stock", "lots", q] as const,
  lot: (id: string) => ["stock", "lot", id] as const,
  inspections: (lotId?: string | null) => ["stock", "inspections", lotId ?? null] as const,
};

/** Stream events → prefixes to invalidate. F0-STANDIN: register with lib/api/stream once it has a registry. */
export const STOCK_STREAM_INVALIDATIONS: Record<string, readonly (readonly unknown[])[]> = {
  "goods_receipt.posted": [stockKeys.all, ["orders", "get_purchase_order"]],
  "goods_receipt.reversed": [stockKeys.all, ["orders", "get_purchase_order"]],
  "lot.updated": [stockKeys.all],
  "lot.allocated": [stockKeys.all],
  "lot.released": [stockKeys.all],
  "inspection.recorded": [stockKeys.all],
};
