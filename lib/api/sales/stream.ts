/**
 * Live updates for sales: which cached queries a domain event touches. Every sales operation's key
 * starts with "orders" (opKey of `/orders/…`), and records also live under their subject domain
 * (`DOMAIN_OF`: quotations, sales-orders, requirements) for generic building blocks.
 *
 * F0-STANDIN: register these with the stream registry once fe/f0-core ships one
 * (`registerStreamInvalidation(subjectType, keys)`); until then `salesKeysFor` is called by the
 * shell's stream subscription or by tests.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { DOMAIN_OF } from "@/lib/api/core/keys";

export const SALES_SUBJECTS = ["requirement", "quotation", "sales_order"] as const;
export type SalesSubject = (typeof SALES_SUBJECTS)[number];

/** Event names the backend emits for sales records (audit `event`), by subject. */
export const SALES_EVENTS: Readonly<Record<SalesSubject, readonly string[]>> = {
  requirement: ["requirement.created", "requirement.updated", "requirement.status_changed", "requirement.archived", "requirement.restored", "requirement.analysed"],
  quotation: ["quotation.created", "quotation.updated", "quotation.status_changed", "quotation.revised", "quotation.costed", "quotation.response_recorded", "quotation.margin_approval_requested", "quotation.margin_approval_approved", "quotation.margin_approval_rejected", "quotation.archived", "quotation.restored"],
  sales_order: ["sales_order.created", "sales_order.updated", "sales_order.amended", "sales_order.pi_issued", "sales_order.confirmed", "sales_order.cancelled", "sales_order.line_cancelled", "sales_order.archived", "sales_order.restored"],
};

export function isSalesSubject(type: string): type is SalesSubject {
  return (SALES_SUBJECTS as readonly string[]).includes(type);
}

/** Query key prefixes to refresh when a sales record changes. */
export function salesKeysFor(subjectType: string, subjectId?: string): QueryKey[] {
  if (!isSalesSubject(subjectType)) return [];
  const keys: QueryKey[] = [["orders"], [DOMAIN_OF[subjectType]]];
  if (subjectId) keys.push(["audit", subjectType, subjectId], ["interactions", subjectType, subjectId]);
  // A sales order's shipments and POs show its fulfilment; a quotation's acceptance creates an order.
  if (subjectType === "sales_order") keys.push(["shipments"], ["purchase-orders"]);
  return keys;
}

export function invalidateForEvent(qc: QueryClient, event: { subject_type: string; subject_id?: string }): Promise<unknown> {
  return Promise.all(salesKeysFor(event.subject_type, event.subject_id).map((queryKey) => qc.invalidateQueries({ queryKey })));
}
