"use client";

/**
 * The open shipment, shared by the record header and every tab (SHP-03, 03a–03m, 19): the route key (the
 * reference in the URL), the record and its summary, what the person may do, and the dialogs the header and tabs
 * open (SHP-04, 05, 15, 16, 17, 18, 21, 22). ship-ops' Booking and Containers tabs read it too:
 *   const { id, detail, canWrite } = useShipmentRecord();
 */
import { createContext, useContext } from "react";
import type { InlandTrip, Milestone, MilestoneCode, ShipmentDetail, ShipmentLine, ShipmentSummary, Track } from "@/lib/api/shipments";
import type { ShipmentTab } from "@/lib/api/shipments/logic";

export type ShipmentDialog =
  | { kind: "status"; track?: Track; to?: string }
  | { kind: "terms" }
  | { kind: "line"; line?: ShipmentLine }
  | { kind: "milestone"; code?: MilestoneCode; milestone?: Milestone; revision?: boolean }
  | { kind: "split" }
  | { kind: "merge" }
  | { kind: "trip"; trip?: InlandTrip }
  | { kind: "share" }
  | { kind: "duplicate" };

export interface ShipmentRecordCtx {
  /** The route key: the reference ("EXP-0418") or the id, as in the URL. */
  routeKey: string;
  id: string;
  detail: ShipmentDetail;
  summary: ShipmentSummary | undefined;
  /** trade:write and the shipment is open (not closed or cancelled). */
  canWrite: boolean;
  /** finance:read: values, money tab, costs. */
  canFinance: boolean;
  /** Closed or cancelled: everything is read-only. */
  readOnly: boolean;
  href: (tab: ShipmentTab) => string;
  /** The right rail (deadlines, related, comments) is showing beside the tabs. */
  railVisible: boolean;
  open: (d: ShipmentDialog) => void;
}

export const ShipmentRecordContext = createContext<ShipmentRecordCtx | null>(null);

export function useShipmentRecord(): ShipmentRecordCtx {
  const ctx = useContext(ShipmentRecordContext);
  if (!ctx) throw new Error("useShipmentRecord must be used inside the shipment record layout");
  return ctx;
}

/** The record when rendered inside the shipment layout, else null (shared components used elsewhere). */
export function useOptionalShipmentRecord(): ShipmentRecordCtx | null {
  return useContext(ShipmentRecordContext);
}
