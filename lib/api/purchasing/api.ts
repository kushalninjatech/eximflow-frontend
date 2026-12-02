/** The purchasing domain's interface (PO-01…PO-05). */
import type { WriteOptions } from "@/lib/api/products/api";
import type {
  OutgoingPayment,
  OutgoingPaymentCreate,
  PurchaseOrderBoard,
  PurchaseOrderCreate,
  PurchaseOrderDetail,
  PurchaseOrderGroupBy,
  PurchaseOrderPage,
  PurchaseOrderQuery,
  PurchaseOrderTransition,
  PurchaseOrderUpdate,
} from "./types";

export type PurchaseOrderListParams = Omit<PurchaseOrderQuery, "group_by" | "show_empty">;
export type PurchaseOrderBoardParams = PurchaseOrderListParams & { group_by: PurchaseOrderGroupBy; show_empty?: boolean };

export interface PurchasingApi {
  list(query?: PurchaseOrderListParams, signal?: AbortSignal): Promise<PurchaseOrderPage>;
  /** PO-01 board by status (`stage`) or supplier, with per-currency totals per column. */
  board(query: PurchaseOrderBoardParams, signal?: AbortSignal): Promise<PurchaseOrderBoard>;
  get(id: string, signal?: AbortSignal): Promise<PurchaseOrderDetail>;
  create(body: PurchaseOrderCreate, opts?: WriteOptions): Promise<PurchaseOrderDetail>;
  /** Lines and terms on a draft; supplier dates (PO-04) while open. `acknowledged_on` on an issued order acknowledges it. */
  update(id: string, body: PurchaseOrderUpdate, version: number): Promise<PurchaseOrderDetail>;
  transition(id: string, body: PurchaseOrderTransition, version: number | null): Promise<PurchaseOrderDetail>;
  /** Archive a draft; issued orders are cancelled with a reason instead (409 `not_a_draft`). */
  archive(id: string, version: number): Promise<void>;
  restore(id: string): Promise<PurchaseOrderDetail>;

  /* PO-05 supplier advances. MOCK: /outgoing-payments is not in openapi.json yet. */
  payments(purchaseOrderId: string, signal?: AbortSignal): Promise<OutgoingPayment[]>;
  /** Record a payment already made (paid_on + reference) or request one, which waits for an approval. */
  createPayment(body: OutgoingPaymentCreate, opts?: WriteOptions): Promise<OutgoingPayment>;
  /** Decide the payment's approval (the Approvals queue does this; exposed for the record page's inline approve). */
  decidePayment(id: string, decision: "approve" | "reject", reason?: string | null): Promise<OutgoingPayment>;
  /** After approval, mark it paid with the bank reference. */
  markPaymentPaid(id: string, body: { paid_on: string; reference: string }, version: number): Promise<OutgoingPayment>;
  cancelPayment(id: string, reason: string, version: number): Promise<OutgoingPayment>;
}
