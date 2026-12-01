/**
 * Purchasing (screen group G: PO-01…PO-05). Purchase orders on /orders/purchase-orders; supplier advances on
 * /outgoing-payments (MOCK until the backend ships it). Screens use ./hooks.
 */
import { getApiMode } from "@/lib/api/core/config";
import { defineMockOp, opKey } from "@/lib/api/core/ops";
import { versionFrom } from "@/lib/api/products/mock-kit";
import type { PurchaseOrderBoardParams, PurchaseOrderListParams, PurchasingApi } from "./api";
import { httpPurchasingApi } from "./http";
import { mockPurchasingApi as m } from "./mock";
import type { PurchaseOrderBoard, PurchaseOrderPage } from "./types";

export type * from "./types";
export type * from "./api";
export * from "./logic";
export { httpPurchasingApi } from "./http";
export { mockPurchasingApi, resetPurchasingMock, registerPurchaseOrderDependents, mockPurchaseOrder, mockPurchaseOrders } from "./mock";
export { SALES_ORDERS, SHIPMENTS } from "./fixtures";

export function purchasingApi(): PurchasingApi {
  return getApiMode() === "http" ? httpPurchasingApi : m;
}

let registered = false;
export function registerPurchasingMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("list_purchase_orders", ({ query }) => (query?.group_by ? m.board({ ...query, group_by: query.group_by }) : m.list(query ?? {})) as Promise<PurchaseOrderPage | PurchaseOrderBoard>);
  defineMockOp("get_purchase_order", ({ path }) => m.get(path!.purchase_order_id));
  defineMockOp("create_purchase_order", ({ body }) => m.create(body!));
  defineMockOp("update_purchase_order", ({ path, body, ifMatch }) => m.update(path!.purchase_order_id, body!, versionFrom(ifMatch)));
  defineMockOp("transition_purchase_order", ({ path, body, ifMatch }) => m.transition(path!.purchase_order_id, body!, ifMatch ? versionFrom(ifMatch) : null));
  defineMockOp("delete_purchase_order", async ({ path, ifMatch }) => void (await m.archive(path!.purchase_order_id, versionFrom(ifMatch))));
  defineMockOp("restore_purchase_order", ({ path }) => m.restore(path!.purchase_order_id));
}
registerPurchasingMockOps();

/** Keys under the operations' domain ("orders"), narrowed to purchase orders so sales lists don't refetch. */
export const purchasingKeys = {
  all: ["orders", "list_purchase_orders"] as const,
  list: (q: PurchaseOrderListParams = {}) => [...opKey("list_purchase_orders", { query: q }), "infinite"] as const,
  board: (q: PurchaseOrderBoardParams) => opKey("list_purchase_orders", { query: q }),
  detail: (id: string) => opKey("get_purchase_order", { path: { purchase_order_id: id } }),
  payments: (id: string) => ["outgoing-payments", "purchase_order", id] as const,
};

/** Stream events → prefixes to invalidate. F0-STANDIN: register with lib/api/stream once it has a registry. */
export const PURCHASING_STREAM_INVALIDATIONS: Record<string, readonly (readonly unknown[])[]> = {
  "purchase_order.created": [purchasingKeys.all],
  "purchase_order.updated": [purchasingKeys.all, ["orders", "get_purchase_order"]],
  "purchase_order.acknowledged": [purchasingKeys.all, ["orders", "get_purchase_order"]],
  "purchase_order.issued": [purchasingKeys.all, ["orders", "get_purchase_order"]],
  "purchase_order.cancelled": [purchasingKeys.all, ["orders", "get_purchase_order"]],
  "purchase_order.archived": [purchasingKeys.all],
  "approval.decided": [["outgoing-payments"]],
};
