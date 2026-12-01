"use client";

// Plan §3.5: the phase pill leads, then four labelled lanes (Operations · Documents · Money · Regulatory) with
// step pips. Colour = meaning: a complete lane is ok, a lane on a shipment on hold is warn, everything else is
// neutral (the risk colour lives on the risk chip, not here).
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Tooltip } from "@/components/ui";
import type { ParallelTrack, ShipmentPhase, ShipmentTracks } from "@/lib/api/shipments";
import { trackLanes, type Lane } from "@/lib/api/shipments/logic";
import { formatRelative } from "@/lib/format";
import { useShipLabels, useShipT } from "../i18n";

const PHASE_STEPS: ShipmentPhase[] = ["planning", "pre_shipment", "in_transit", "post_shipment"];

/** The shipment's phase: four progress dots and the label; only "On hold" carries a status colour. */
export function PhasePill({ phase, label, size = "md", className }: { phase: ShipmentPhase; label?: string | null; size?: "sm" | "md"; className?: string }) {
  const L = useShipLabels();
  const filled = phase === "ready_to_close" || phase === "closed" ? 4 : PHASE_STEPS.indexOf(phase) + 1;
  const muted = phase === "closed" || phase === "cancelled";
  return (
    <span
      data-phase={phase}
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border font-semibold",
        size === "sm" ? "h-5 px-2 text-[11.5px]" : "h-6 px-2.5 text-[12px]",
        phase === "on_hold" ? "border-warn-line bg-warn-tint text-warn-ink" : phase === "ready_to_close" ? "border-ok-line bg-ok-tint text-ok-ink" : muted ? "border-line bg-subtle text-ink-4" : "border-line bg-panel text-ink-2",
        className,
      )}
    >
      {phase !== "on_hold" && phase !== "cancelled" && (
        <span aria-hidden="true" className="flex gap-0.5">
          {PHASE_STEPS.map((p, i) => (
            <span key={p} className={cn("size-1.5 rounded-full", i < filled ? (muted ? "bg-ink-5" : phase === "ready_to_close" ? "bg-ok" : "bg-action") : "bg-line")} />
          ))}
        </span>
      )}
      {L.phase(phase, label)}
    </span>
  );
}

function Pips({ lane, onHold, size }: { lane: Lane; onHold: boolean; size: "row" | "header" | "phone" }) {
  const skipped = lane.pips.every((p) => p.pip === "skipped");
  return (
    <span aria-hidden="true" className={cn("flex min-w-0 flex-1", size === "row" ? "gap-[2px]" : "gap-[3px]")}>
      {lane.pips.map((p, i) => {
        const current = p.pip === "current";
        const done = p.pip === "done";
        return (
          <span
            key={`${p.state}-${i}`}
            className={cn(
              "min-w-[5px] flex-1 rounded-full transition-colors duration-300 [transition-timing-function:var(--ease-out-expo)]",
              size === "row" ? "h-[5px]" : "h-1.5",
              skipped
                ? "bg-[repeating-linear-gradient(135deg,var(--color-line)_0_2px,transparent_2px_4px)]"
                : lane.complete
                  ? "bg-ok"
                  : done
                    ? "bg-ink-3"
                    : current
                      ? onHold
                        ? "bg-warn"
                        : "bg-ink-3 shadow-[0_0_0_2px_var(--color-panel),0_0_0_3px_var(--color-ink-5)]"
                      : "bg-line",
            )}
          />
        );
      })}
    </span>
  );
}

export interface TrackLanesProps {
  tracks: ShipmentTracks;
  size?: "row" | "header" | "phone";
  onHold?: boolean;
  /** Pack setting: hide the "Realised" step where the pack doesn't realise proceeds. */
  realisationRequired?: boolean;
  /** Each lane becomes a button (opens Change status on that track). */
  onOpen?: (track: ParallelTrack) => void;
  className?: string;
}

/** The four status tracks in three sizes: `row` (list rows, board cards), `header` (record page), `phone` (stacked). */
export function TrackLanes({ tracks, size = "row", onHold = false, realisationRequired, onOpen, className }: TrackLanesProps) {
  const t = useShipT();
  const L = useShipLabels();
  const lanes = trackLanes(tracks, { onHold, realisationRequired });

  const name = (lane: Lane) => {
    const state = L.state(lane.track, lane.state, lane.state_label);
    if (lane.pips.every((p) => p.pip === "skipped")) return t("tracks.laneSkipped", { track: L.track(lane.track) });
    const at = Math.max(0, lane.pips.findIndex((p) => p.state === lane.state));
    return t("tracks.laneLabel", { track: L.track(lane.track), state, step: at + 1, steps: lane.pips.length });
  };

  if (size === "row")
    return (
      <span role="group" aria-label={t("tracks.lanesLabel")} className={cn("grid w-full min-w-[148px] max-w-[220px] grid-cols-4 gap-2", className)}>
        {lanes.map((lane) => (
          <Tooltip key={lane.track} content={`${L.track(lane.track)} · ${L.state(lane.track, lane.state, lane.state_label)}`}>
            <span role="img" aria-label={name(lane)} tabIndex={-1} className="flex min-w-0 items-center">
              <Pips lane={lane} onHold={onHold} size="row" />
            </span>
          </Tooltip>
        ))}
      </span>
    );

  const cell = (lane: Lane, children: ReactNode) =>
    onOpen ? (
      <button
        key={lane.track}
        type="button"
        onClick={() => onOpen(lane.track)}
        aria-label={`${name(lane)}. ${t("tracks.open", { track: L.track(lane.track) })}`}
        className="press group/lane flex min-w-0 flex-col gap-1.5 rounded-control px-2 py-1.5 text-start transition-colors hover:bg-hover focus-visible:bg-hover max-md:min-h-11"
      >
        {children}
      </button>
    ) : (
      <div key={lane.track} role="img" aria-label={name(lane)} className="flex min-w-0 flex-col gap-1.5 px-2 py-1.5">
        {children}
      </div>
    );

  return (
    <div role="group" aria-label={t("tracks.lanesLabel")} className={cn("grid", size === "phone" ? "grid-cols-2 gap-1" : "grid-cols-2 gap-x-2 gap-y-1 md:grid-cols-4", className)}>
      {lanes.map((lane) => {
        const skipped = lane.pips.every((p) => p.pip === "skipped");
        return cell(
          lane,
          <>
            <span className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4">{size === "phone" ? L.trackShort(lane.track) : L.track(lane.track)}</span>
              {size === "header" && lane.since && !skipped && (
                <span suppressHydrationWarning className="truncate text-[11px] tabular-nums text-ink-5 opacity-0 transition-opacity group-hover/lane:opacity-100 group-focus-visible/lane:opacity-100 max-md:hidden">
                  {t("tracks.since", { when: formatRelative(lane.since) })}
                </span>
              )}
            </span>
            <span className={cn("truncate text-[13px] font-medium", lane.complete ? "text-ok-ink" : onHold ? "text-warn-ink" : skipped ? "text-ink-4" : "text-ink")}>{L.state(lane.track, lane.state, lane.state_label)}</span>
            <Pips lane={lane} onHold={onHold} size={size} />
          </>,
        );
      })}
    </div>
  );
}
