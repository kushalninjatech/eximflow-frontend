"use client";

// What a blocked move still needs, each linked to where it is fixed: a document → the Documents tab, a milestone
// → the Milestone dialog, another track → Change status on that track, cargo → Cargo, a booking → Booking.
import Link from "next/link";
import { cn } from "@/lib/cn";
import { IconArrowRight } from "@/components/ui";
import type { MilestoneCode, ParallelTrack } from "@/lib/api/shipments";
import { parseRequirement, tabHref } from "@/lib/api/shipments/logic";
import { useShipLabels, useShipT } from "../i18n";

export interface RequirementActions {
  /** Route key of the shipment (its reference). */
  shipmentKey: string;
  onMilestone?: (code: MilestoneCode) => void;
  onTrack?: (track: ParallelTrack) => void;
}

export function RequirementChips({ missing, labels, actions, className }: { missing: readonly string[]; labels?: readonly string[]; actions: RequirementActions; className?: string }) {
  const t = useShipT();
  const L = useShipLabels();
  if (missing.length === 0) return null;
  const chip = "inline-flex min-h-7 max-w-full items-center gap-1.5 rounded-[7px] border border-block-line/70 bg-block-tint/50 px-2 py-0.5 text-start text-[12.5px] leading-[18px] text-ink-2 transition-colors hover:border-block-line hover:bg-block-tint max-md:min-h-11";

  return (
    <ul className={cn("m-0 flex list-none flex-wrap gap-1.5 p-0", className)} aria-label={t("requirement.needs")}>
      {missing.map((code, i) => {
        const text = labels?.[i] ?? code;
        const r = parseRequirement(code);
        const inner = (hint: string) => (
          <>
            <span className="min-w-0">{text}</span>
            <span className="sr-only">. {hint}</span>
            <IconArrowRight size={11} className="shrink-0 text-ink-4 rtl:-scale-x-100" />
          </>
        );
        let node;
        if (r.kind === "document") node = <Link href={`${tabHref(actions.shipmentKey, "documents")}#doc-${r.code}`} className={chip}>{inner(t("requirement.fixDocument"))}</Link>;
        else if (r.kind === "milestone" && actions.onMilestone) node = <button type="button" onClick={() => actions.onMilestone?.(r.code)} className={chip}>{inner(t("requirement.fixMilestone"))}</button>;
        else if ((r.kind === "track" || r.kind === "facts") && r.track !== "shipment" && actions.onTrack)
          node = <button type="button" onClick={() => actions.onTrack?.(r.track as ParallelTrack)} className={chip}>{inner(r.kind === "facts" ? t("requirement.fixFacts") : t("requirement.fixTrack", { track: L.track(r.track) }))}</button>;
        else if (r.kind === "simple" && r.code === "cargo_lines") node = <Link href={tabHref(actions.shipmentKey, "cargo")} className={chip}>{inner(t("requirement.fixCargo"))}</Link>;
        else if (r.kind === "simple" && r.code === "confirmed_booking") node = <Link href={tabHref(actions.shipmentKey, "booking")} className={chip}>{inner(t("requirement.fixBooking"))}</Link>;
        else node = <span className={cn(chip, "hover:border-block-line/70 hover:bg-block-tint/50")}>{text}</span>;
        return <li key={code} className="max-w-full">{node}</li>;
      })}
    </ul>
  );
}
