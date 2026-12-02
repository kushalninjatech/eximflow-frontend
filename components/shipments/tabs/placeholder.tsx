"use client";

// Stand-in for the tabs ship-ops builds (SHP-03d Booking, SHP-03e Containers and packing) until their pages land.
import { EmptyState } from "@/components/ui";
import { useShipT } from "../i18n";
import { useShipmentRecord } from "../record/context";

export function TabPlaceholder({ tab }: { tab: "booking" | "containers" }) {
  const t = useShipT();
  const { detail } = useShipmentRecord();
  return (
    <div data-screen={tab === "booking" ? "SHP-03d" : "SHP-03e"} className="rounded-card border border-dashed border-line bg-panel">
      <EmptyState drawing="ship" title={t("record.placeholder.title", { tab: t(`record.tabs.${tab}`) })}>
        {t("record.placeholder.body", { ref: detail.ref })}
      </EmptyState>
    </div>
  );
}
