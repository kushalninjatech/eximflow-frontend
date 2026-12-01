/**
 * Live updates for sales. Every sales operation's query key starts with "orders" (opKey of
 * `/orders/…`), while the stream's default rule refreshes the subject's domain (`DOMAIN_OF`:
 * quotations, sales-orders, requirements). These rules add the "orders" prefix (lists, records,
 * boards, pipeline) plus derived data, and the mock adapters emit the same events after writes so
 * other open screens refresh exactly as they would from the real stream.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";
import { DOMAIN_OF } from "@/lib/api/core/keys";
import { emitMockStreamEvent, registerStreamAttention, registerStreamInvalidation } from "@/lib/api/stream";

export const SALES_SUBJECTS = ["requirement", "quotation", "sales_order"] as const;
export type SalesSubject = (typeof SALES_SUBJECTS)[number];

/** Event names the backend emits for sales records (audit `event`), by subject. */
export const SALES_EVENTS: Readonly<Record<SalesSubject, readonly string[]>> = {
  requirement: ["requirement.created", "requirement.updated", "requirement.status_changed", "requirement.archived", "requirement.restored", "requirement.analysed"],
  quotation: ["quotation.created", "quotation.updated", "quotation.status_changed", "quotation.revised", "quotation.costed", "quotation.response_recorded", "quotation.margin_approval_requested", "quotation.margin_approval_approved", "quotation.margin_approval_rejected", "quotation.archived", "quotation.restored"],
  sales_order: ["sales_order.created", "sales_order.updated", "sales_order.amended", "sales_order.pi_issued", "sales_order.confirmed", "sales_order.cancelled", "sales_order.line_cancelled", "sales_order.archived", "sales_order.restored"],
};

export function isSalesSubject(type: string | null | undefined): type is SalesSubject {
  return !!type && (SALES_SUBJECTS as readonly string[]).includes(type);
}

/** Query key prefixes to refresh when a sales record changes. */
export function salesKeysFor(subjectType: string | null | undefined, subjectId?: string | null): QueryKey[] {
  if (!isSalesSubject(subjectType)) return [];
  const keys: QueryKey[] = [["orders"], [DOMAIN_OF[subjectType]]];
  if (subjectId) keys.push(["audit", subjectType, subjectId], ["interactions", subjectType, subjectId]);
  // A sales order's shipments and POs show its fulfilment.
  if (subjectType === "sales_order") keys.push(["shipments"], ["purchase-orders"]);
  return keys;
}

export function invalidateForEvent(qc: QueryClient, event: { subject_type?: string | null; subject_id?: string | null }): Promise<unknown> {
  return Promise.all(salesKeysFor(event.subject_type, event.subject_id).map((queryKey) => qc.invalidateQueries({ queryKey })));
}

let registered = false;

/** Register the sales rules with the stream registry (idempotent; called when a sales module loads). */
export function registerSalesStream(): void {
  if (registered) return;
  registered = true;
  for (const subject of SALES_SUBJECTS) registerStreamInvalidation(`${subject}.`, (e) => salesKeysFor(e.subject_type ?? subject, e.subject_id));
  // Things that need a person: a margin waiting for approval.
  registerStreamAttention("quotation.margin_approval_requested", (e) => ({ text: "A quotation's margin is waiting for your approval", tone: "info", href: e.subject_id ? `/sales/quotations/${e.subject_id}` : undefined }));
}

/** Mock adapters: announce a write the way the backend's event bus would. */
export function emitSalesEvent(type: string, subjectType: SalesSubject, subjectId: string, payload: Record<string, unknown> = {}): void {
  emitMockStreamEvent({ type, subject_type: subjectType, subject_id: subjectId, payload });
}

type EventTuple = [type: string, subject: SalesSubject, id: string | null | undefined];
/** Gets `(args, result)`; typed loosely so each spec can name its own argument and result types. */
type EventSpec = (...p: never[]) => EventTuple[];

/**
 * Wrap a mock adapter so each successful write announces itself on the mock stream:
 * `withEvents(api, { update: ([id]) => [["quotation.updated", "quotation", id]] })`.
 */
export function withEvents<T extends object>(api: T, spec: { [K in keyof T]?: EventSpec }): T {
  const out = { ...api } as Record<string, unknown>;
  for (const [name, fn] of Object.entries(spec) as [string, EventSpec][]) {
    const original = (api as Record<string, (...a: unknown[]) => Promise<unknown>>)[name];
    out[name] = async (...args: unknown[]) => {
      const result = await original(...args);
      const events = (fn as unknown as (a: unknown[], r: unknown) => EventTuple[])(args, result);
      for (const [type, subject, id] of events) if (id) emitSalesEvent(type, subject, id);
      return result;
    };
  }
  return out as T;
}
