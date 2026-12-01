/** HTTP adapter for purchasing: the typed client on /orders/purchase-orders; supplier payments are MOCK paths. */
import { etagFor } from "@/lib/api/core/etag";
import { request } from "@/lib/api/core/http";
import { api } from "@/lib/api/core/typed";
import type { PurchasingApi } from "./api";
import type { OutgoingPayment, PurchaseOrderBoard, PurchaseOrderPage } from "./types";

const enc = encodeURIComponent;

export const httpPurchasingApi: PurchasingApi = {
  list: (query = {}, signal) => api.get("/orders/purchase-orders", { query, signal }) as Promise<PurchaseOrderPage>,
  board: (query, signal) => api.get("/orders/purchase-orders", { query, signal }) as Promise<PurchaseOrderBoard>,
  get: (purchase_order_id, signal) => api.get("/orders/purchase-orders/{purchase_order_id}", { path: { purchase_order_id }, signal }),
  create: (body, opts) => api.post("/orders/purchase-orders", { body, idempotencyKey: opts?.idempotencyKey, signal: opts?.signal }),
  update: (purchase_order_id, body, version) => api.patch("/orders/purchase-orders/{purchase_order_id}", { path: { purchase_order_id }, body, ifMatch: etagFor(version) }),
  transition: (purchase_order_id, body, version) =>
    api.post("/orders/purchase-orders/{purchase_order_id}/transitions", { path: { purchase_order_id }, body, ifMatch: version === null ? undefined : etagFor(version), idempotencyKey: false }),
  archive: async (purchase_order_id, version) => {
    await api.delete("/orders/purchase-orders/{purchase_order_id}", { path: { purchase_order_id }, ifMatch: etagFor(version) });
  },
  restore: (purchase_order_id) => api.post("/orders/purchase-orders/{purchase_order_id}/restore", { path: { purchase_order_id } }),

  // MOCK: GET /outgoing-payments?purchase_order_id= not in openapi.json
  payments: (id, signal) => request<{ items: OutgoingPayment[] }>("/outgoing-payments", { query: { purchase_order_id: id }, signal }).then((p) => p.items),
  // MOCK: POST /outgoing-payments not in openapi.json
  createPayment: (body, opts) => request<OutgoingPayment>("/outgoing-payments", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // The decision goes through the approval the payment created (POST /approvals/{approval_id}/approve|reject, in openapi.json);
  // MOCK: GET /outgoing-payments/{id} (to find the approval and re-read the payment) not in openapi.json
  decidePayment: async (id, decision, reason) => {
    const p = await request<OutgoingPayment>(`/outgoing-payments/${enc(id)}`);
    if (!p.approval_id) throw new Error("This payment has no approval to decide.");
    if (decision === "approve") await api.post("/approvals/{approval_id}/approve", { path: { approval_id: p.approval_id }, body: { allow_similar: false } });
    else await api.post("/approvals/{approval_id}/reject", { path: { approval_id: p.approval_id }, body: { reason: reason ?? "" } });
    return request<OutgoingPayment>(`/outgoing-payments/${enc(id)}`);
  },
  // MOCK: PATCH /outgoing-payments/{id} not in openapi.json
  markPaymentPaid: (id, body, version) => request<OutgoingPayment>(`/outgoing-payments/${enc(id)}`, { method: "PATCH", body: { status: "paid", ...body }, ifMatch: etagFor(version) }),
  // MOCK: POST /outgoing-payments/{id}/cancel not in openapi.json
  cancelPayment: (id, reason, version) => request<OutgoingPayment>(`/outgoing-payments/${enc(id)}/cancel`, { method: "POST", body: { reason }, ifMatch: etagFor(version) }),
};
