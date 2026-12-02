/**
 * Query keys for portals. The workspace side lives under `external-users` and `portal-uploads`; the outside
 * person's views under `portal` (its own domain: a workspace invalidation never refetches someone else's portal).
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { StreamEvent } from "@/lib/api/stream/types";
import type { ExternalUserFilters, PortalShipmentFilters, UploadReviewFilters } from "./types";

export const portalsKeys = {
  externalUsers: ["external-users"] as const,
  externalUserList: (filters: ExternalUserFilters) => ["external-users", "list", filters] as const,
  externalUser: (id: string) => ["external-users", "detail", id] as const,
  uploads: ["portal-uploads"] as const,
  uploadList: (filters: UploadReviewFilters) => ["portal-uploads", "list", filters] as const,
  portal: ["portal"] as const,
  me: () => ["portal", "me"] as const,
  shipments: () => ["portal", "shipments"] as const,
  shipmentList: (filters: PortalShipmentFilters) => ["portal", "shipments", "list", filters] as const,
  shipment: (id: string) => ["portal", "shipments", "detail", id] as const,
  orders: () => ["portal", "orders"] as const,
  invoices: () => ["portal", "invoices"] as const,
  purchaseOrders: () => ["portal", "purchase-orders"] as const,
  purchaseOrder: (id: string) => ["portal", "purchase-orders", "detail", id] as const,
};

export function portalEventKeys(e: Pick<StreamEvent, "type" | "subject_type" | "subject_id" | "payload">): (readonly unknown[])[] {
  if (e.type.startsWith("external_user.")) return [portalsKeys.externalUsers];
  if (e.type.startsWith("portal_upload.")) {
    const keys: (readonly unknown[])[] = [portalsKeys.uploads, portalsKeys.externalUsers];
    if (e.subject_type === "shipment" && e.subject_id) keys.push(portalsKeys.shipment(e.subject_id), ["shipments", "detail", e.subject_id]);
    if (e.subject_type === "purchase_order" && e.subject_id) keys.push(portalsKeys.purchaseOrder(e.subject_id));
    return keys;
  }
  if (e.type === "shipment.milestone_recorded" && e.subject_id) return [portalsKeys.shipment(e.subject_id), portalsKeys.shipments(), ["public-shares"]];
  if (e.type.startsWith("purchase_order.") && e.subject_id) return [portalsKeys.purchaseOrder(e.subject_id), portalsKeys.purchaseOrders()];
  return [];
}

export const PORTAL_STREAM_PREFIXES = ["external_user.", "portal_upload.", "shipment.milestone_recorded", "purchase_order."] as const;

let registered = false;

export function registerPortalsStream(): void {
  if (registered) return;
  registered = true;
  for (const prefix of PORTAL_STREAM_PREFIXES) registerStreamInvalidation(prefix, (e) => portalEventKeys(e));
}
