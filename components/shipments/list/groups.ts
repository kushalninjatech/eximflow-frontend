"use client";

// SHP-01 groupings: by phase, by one status track, by risk or by customer, each in workflow order. Shared by the
// table's group headers and the board's columns.
import { useMemo } from "react";
import type { GroupDef } from "@/components/patterns";
import type { ShipmentRow } from "@/lib/api/shipments";
import { PHASES, RISK_ORDER, TRACK_PATHS } from "@/lib/api/shipments/logic";
import { useShipLabels, useShipT } from "../i18n";

export interface ShipmentGroupDef extends GroupDef<ShipmentRow> {
  /** Show columns with no shipments (board). */
  showEmpty?: boolean;
}

export const GROUP_IDS = ["phase", "ops", "documents", "money", "regulatory", "risk", "customer"] as const;
export type ShipmentGroupId = (typeof GROUP_IDS)[number];

export function useShipmentGroups(showEmpty = false): ShipmentGroupDef[] {
  const t = useShipT();
  const L = useShipLabels();
  return useMemo(
    () => [
      { id: "phase", label: t("list.group.phase"), value: (r) => r.phase, labelOf: (k) => L.phase(k as ShipmentRow["phase"]), order: PHASES, showEmpty },
      ...(["ops", "documents", "money", "regulatory"] as const).map((track) => ({
        id: track,
        label: L.track(track),
        value: (r: ShipmentRow) => r.tracks[track].state,
        labelOf: (k: string) => L.state(track, k),
        order: [...TRACK_PATHS[track], ...(track === "regulatory" ? ["not_applicable"] : [])],
        showEmpty,
      })),
      { id: "risk", label: t("list.group.risk"), value: (r) => r.risk_level, labelOf: (k) => L.risk(k as ShipmentRow["risk_level"]), order: RISK_ORDER, showEmpty },
      { id: "customer", label: t("list.group.customer"), value: (r) => r.customer_id, labelOf: (_k, r) => r?.customer_name ?? t("list.group.noCustomer"), showEmpty: false },
    ],
    [t, L, showEmpty],
  );
}
