/**
 * Query keys for shipments and the live-update rules that keep them fresh.
 *
 * Everything about one shipment sits under `["shipments", "detail", id, …]`, so a `shipment.*` event (which the
 * stream already maps to `["shipments"]`) refetches the record, its summary and its tabs. Records other modules
 * own that a shipment shows (tasks, messages, invoices, customs…) sit under their own domain with the shipment
 * as the subject, so their events refresh them too.
 */
import type { QueryKey } from "@tanstack/react-query";
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { StreamEvent } from "@/lib/api/stream/types";
import type { ShipmentListQuery, Track } from "./types";

export type ShipmentPart =
  | "summary"
  | "lines"
  | "milestones"
  | "tracking"
  | "subscriptions"
  | "exceptions"
  | "requirements"
  | "track-changes"
  | "timeline"
  | "trips"
  | "share-links"
  | "costs"
  | "customs-job";

export const shipmentsKeys = {
  all: ["shipments"] as const,
  lists: () => ["shipments", "list"] as const,
  list: (query: ShipmentListQuery) => ["shipments", "list", query] as const,
  infinite: (query: ShipmentListQuery) => ["shipments", "list", query, "infinite"] as const,
  gantt: (from: string, to: string) => ["shipments", "view", "gantt", from, to] as const,
  calendar: (week: string | null) => ["shipments", "view", "calendar", week] as const,
  map: () => ["shipments", "view", "map"] as const,
  preference: () => ["view-preferences", "shipments"] as const,
  detail: (id: string) => ["shipments", "detail", id] as const,
  part: (id: string, part: ShipmentPart, params?: unknown) => (params === undefined ? (["shipments", "detail", id, part] as const) : (["shipments", "detail", id, part, params] as const)),
  trackChanges: (id: string, tracks?: readonly Track[]) => ["shipments", "detail", id, "track-changes", tracks ?? []] as const,
  line: (id: string, lineId: string) => ["shipments", "detail", id, "lines", lineId] as const,
  exception: (id: string, exceptionId: string) => ["shipments", "detail", id, "exceptions", exceptionId] as const,

  /* records other modules own, by shipment */
  tasks: (id: string) => ["tasks", "shipment", id] as const,
  messages: (id: string) => ["messages", "shipment", id] as const,
  quotes: (id: string) => ["freight-quotes", "shipment", id] as const,
  quote: (quoteId: string) => ["freight-quotes", "detail", quoteId] as const,
  compare: (params: unknown) => ["freight-quotes", "compare", params] as const,
  invoices: (id: string) => ["invoices", "shipment", id] as const,
  realisations: (id: string) => ["realisations", "shipment", id] as const,
  incentives: (id: string) => ["incentives", "shipment", id] as const,
  declarations: (id: string) => ["customs-declarations", "shipment", id] as const,
  documents: (id: string) => ["documents", "shipment", id] as const,
};

/** Keys a live event refreshes beyond the stream's defaults. */
export function shipmentKeysForEvent(e: StreamEvent): QueryKey[] {
  const head = e.type.split(".")[0];
  const shipmentId = (e.subject_type === "shipment" ? e.subject_id : null) ?? (typeof e.payload?.shipment_id === "string" ? e.payload.shipment_id : null);
  const keys: QueryKey[] = [];
  switch (head) {
    case "freight_quote":
      keys.push(["freight-quotes"]);
      break;
    case "approval":
      // A decided quote or booking request changes the quote's status.
      if (shipmentId) keys.push(["freight-quotes", "shipment", shipmentId]);
      break;
    case "task":
      // Overdue tasks feed the shipment's risk and its open-task counts.
      if (shipmentId) keys.push(shipmentsKeys.detail(shipmentId));
      break;
    case "invoice":
    case "payment":
    case "realisation":
    case "incentive":
    case "customs_declaration":
    case "document":
    case "discrepancy":
      // Facts other modules record move the tracks (ADR 0071): the record, its summary and the list.
      keys.push(shipmentId ? shipmentsKeys.detail(shipmentId) : shipmentsKeys.all, shipmentsKeys.lists());
      break;
  }
  return keys;
}

let streamRegistered = false;

export function registerShipmentsStream(): void {
  if (streamRegistered) return;
  streamRegistered = true;
  for (const prefix of ["freight_quote.", "approval.", "task.", "invoice.", "payment.", "realisation.", "incentive.", "customs_declaration.", "document.", "discrepancy."]) {
    registerStreamInvalidation(prefix, shipmentKeysForEvent);
  }
}
