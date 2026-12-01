/**
 * Purchase orders to suppliers (PO-01…PO-05). Generated contract types, plus the supplier advance
 * (PO-05, `/outgoing-payments`, not in openapi.json yet: hand-written, MOCK).
 */
import type { OpInit } from "@/lib/api/core/ops";
import type { Schema } from "@/lib/api/core/typed";

export type PurchaseOrderRead = Schema<"PurchaseOrderRead">;
export type PurchaseOrderDetail = Schema<"PurchaseOrderDetail">;
export type PurchaseOrderCreate = Schema<"PurchaseOrderCreate">;
export type PurchaseOrderUpdate = Schema<"PurchaseOrderUpdate">;
export type PurchaseOrderLineIn = Schema<"PurchaseOrderLineIn">;
export type PurchaseOrderLineRead = Schema<"PurchaseOrderLineRead">;
export type PurchaseOrderStatus = Schema<"PurchaseOrderStatus">;
export type PurchaseOrderTransition = Schema<"PurchaseOrderTransition">;
export type PurchaseOrderGroupBy = Schema<"PurchaseOrderGroupBy">;
export type PurchaseOrderBoard = Schema<"Board_PurchaseOrderRead_">;
export type PurchaseOrderGroup = Schema<"Group_PurchaseOrderRead_">;
export type PurchaseOrderPage = Schema<"Page_PurchaseOrderRead_">;
export type CurrencyTotal = Schema<"CurrencyTotal">;
export type PricingStatus = Schema<"PricingStatus">;
export type TradeDirection = Schema<"TradeDirection">;
export type IncotermCode = Schema<"app__core__order_constants__IncotermCode">;

export type PurchaseOrderQuery = NonNullable<OpInit<"list_purchase_orders">["query"]>;

/* ---------------- PO-05 supplier advances (MOCK: /outgoing-payments not in openapi.json) ---------------- */

/**
 * Money we pay a supplier. Paying is never automatic (CLAUDE.md rule 4): a request to pay waits for an approval
 * (`awaiting_approval` → `approved` → `paid`, or `rejected`); recording a payment already made elsewhere (with
 * its bank reference) is `recorded` straight away.
 */
export type OutgoingPaymentStatus = "awaiting_approval" | "approved" | "rejected" | "paid" | "recorded" | "cancelled";

export interface OutgoingPayment {
  id: string;
  ref: string;
  kind: "advance" | "balance";
  purchase_order_id: string;
  purchase_order_ref: string;
  supplier_id: string;
  supplier_name: string;
  amount: string;
  currency: string;
  /** Date paid (recorded or marked paid); null while waiting. */
  paid_on: string | null;
  /** Bank or UTR reference. */
  reference: string | null;
  status: OutgoingPaymentStatus;
  /** The approval that must be decided before money leaves (null for a recorded past payment). */
  approval_id: string | null;
  requested_by: string | null;
  decided_by: string | null;
  decided_at: string | null;
  reason: string | null;
  notes: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface OutgoingPaymentCreate {
  purchase_order_id: string;
  kind?: "advance" | "balance";
  amount: string;
  currency: string;
  /** Give both to record a payment already made; omit both to request one (needs approval). */
  paid_on?: string | null;
  reference?: string | null;
  notes?: string | null;
}
