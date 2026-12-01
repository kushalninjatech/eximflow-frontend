/**
 * What a live event does to the cache and to the person:
 * - invalidations: `registerStreamInvalidation("shipment.", (e) => [["shipments"]])` — the default rules already
 *   refetch the event's domain (subject type → query domain) and the open record; register more for derived data.
 * - attention: `registerStreamAttention("approval.created", (e) => "New approval waiting")` — a toast for things
 *   that need someone (never for routine updates).
 * Prefix matching: "shipment." matches "shipment.updated"; "*" matches everything.
 */
import type { QueryKey } from "@tanstack/react-query";
import { DOMAIN_OF, type SubjectType } from "@/lib/api/core/keys";
import type { StreamEvent } from "./types";

export type InvalidationFn = (event: StreamEvent) => readonly QueryKey[] | QueryKey | null | undefined;
export type AttentionFn = (event: StreamEvent) => string | { text: string; tone?: "ok" | "block" | "info"; href?: string } | null | undefined;

const invalidations = new Map<string, Set<InvalidationFn>>();
const attention = new Map<string, Set<AttentionFn>>();

function add<T>(map: Map<string, Set<T>>, prefix: string, fn: T): () => void {
  let set = map.get(prefix);
  if (!set) map.set(prefix, (set = new Set()));
  set.add(fn);
  return () => {
    set!.delete(fn);
    if (!set!.size) map.delete(prefix);
  };
}

function matching<T>(map: Map<string, Set<T>>, type: string): T[] {
  const out: T[] = [];
  for (const [prefix, fns] of map) if (prefix === "*" || type === prefix || type.startsWith(prefix)) out.push(...fns);
  return out;
}

export function registerStreamInvalidation(eventTypePrefix: string, queryKeyFn: InvalidationFn): () => void {
  return add(invalidations, eventTypePrefix, queryKeyFn);
}

export function registerStreamAttention(eventTypePrefix: string, fn: AttentionFn): () => void {
  return add(attention, eventTypePrefix, fn);
}

/** Event type prefix → query domain, for events whose subject type isn't in DOMAIN_OF. */
const TYPE_DOMAIN: Record<string, string> = {
  approval: "approvals",
  automation: "automations",
  ai_feature: "ai",
  booking: "shipments",
  bookings: "shipments",
  container: "shipments",
  containers: "shipments",
  customs_declaration: "customs-declarations",
  customs_job: "shipments",
  bank_submission: "bank-submissions",
  comment: "comments",
  contact: "parties",
  task: "tasks",
  notification: "notifications",
};

function isKeyList(v: unknown): v is readonly QueryKey[] {
  return Array.isArray(v) && v.length > 0 && Array.isArray(v[0]);
}

/** Every query key an event should refetch: defaults (domain + record + sub-resources) plus registered rules. */
export function keysForEvent(event: StreamEvent): QueryKey[] {
  const keys: QueryKey[] = [];
  const head = event.type.split(".")[0];
  const domain = (event.subject_type && DOMAIN_OF[event.subject_type as SubjectType]) || TYPE_DOMAIN[head] || null;
  if (domain) keys.push([domain]);
  if (event.subject_type && event.subject_id) {
    for (const r of ["audit", "files", "comments", "tasks"]) keys.push([r, event.subject_type, event.subject_id]);
  }
  if (head === "approval" || head === "task" || head === "notification") keys.push(["me", "nav-counts"], ["notifications"]);
  if (head === "ai_feature") keys.push(["ai"]);
  for (const fn of matching(invalidations, event.type)) {
    const r = fn(event);
    if (!r) continue;
    if (isKeyList(r)) keys.push(...r);
    else keys.push(r as QueryKey);
  }
  const seen = new Set<string>();
  return keys.filter((k) => {
    const h = JSON.stringify(k);
    if (seen.has(h)) return false;
    seen.add(h);
    return true;
  });
}

export function attentionForEvent(event: StreamEvent): { text: string; tone?: "ok" | "block" | "info"; href?: string }[] {
  const out: { text: string; tone?: "ok" | "block" | "info"; href?: string }[] = [];
  for (const fn of matching(attention, event.type)) {
    const r = fn(event);
    if (!r) continue;
    out.push(typeof r === "string" ? { text: r } : r);
  }
  return out;
}

/** Test helper: forget every registered rule. */
export function clearStreamRegistry(): void {
  invalidations.clear();
  attention.clear();
}
