"use client";

/**
 * The shipments catalogue (`messages/en/shipments.json`) and label helpers for the codes the API sends
 * (track states, phases, milestones, cut-offs). Codes the catalogue doesn't know (a newer backend) fall back to
 * the server's own label, then to the code, never to a blank.
 */
import { useMemo } from "react";
import { useT } from "@/lib/i18n";
import type { CutoffKind, DeadlineKind, MilestoneCode, RequiredDocStatus, RiskLevel, ShipmentPhase, Track } from "@/lib/api/shipments";
import { MILESTONE_LABELS, PHASE_LABELS, TRACK_LABELS, TRACK_STATE_LABELS } from "@/lib/api/shipments/logic";

export type ShipT = ReturnType<typeof useShipT>;

export const useShipT = () => useT("shipments");

type Loose = (key: string, values?: Record<string, string | number | Date>) => string;

/** A translator for keys built from API codes (`tracks.state.ops.sailed`); missing ones use `fallback`. */
export function looseT(t: ShipT): (key: string, fallback: string, values?: Record<string, string | number | Date>) => string {
  const loose = t as unknown as Loose & { has: (key: string) => boolean };
  return (key, fallback, values) => (loose.has(key) ? loose(key, values) : fallback);
}

export interface ShipLabels {
  track: (track: Track) => string;
  trackShort: (track: Track) => string;
  state: (track: Track, state: string, serverLabel?: string | null) => string;
  phase: (phase: ShipmentPhase, serverLabel?: string | null) => string;
  milestone: (code: MilestoneCode | string, serverLabel?: string | null) => string;
  cutoff: (kind: CutoffKind | string, serverLabel?: string | null) => string;
  docStatus: (status: RequiredDocStatus | string, serverLabel?: string | null) => string;
  risk: (level: RiskLevel) => string;
  deadline: (kind: DeadlineKind | string) => string;
  direction: (d: string) => string;
  mode: (m: string) => string;
}

export function useShipLabels(): ShipLabels {
  const t = useShipT();
  return useMemo(() => {
    const l = looseT(t);
    return {
      track: (track) => l(`tracks.name.${track}`, TRACK_LABELS[track] ?? track),
      trackShort: (track) => l(`tracks.short.${track}`, TRACK_LABELS[track] ?? track),
      state: (track, state, server) => l(`tracks.state.${track}.${state}`, server ?? TRACK_STATE_LABELS[track]?.[state] ?? state),
      phase: (phase, server) => l(`phase.${phase}`, server ?? PHASE_LABELS[phase] ?? phase),
      milestone: (code, server) => l(`milestone.${code}`, server ?? MILESTONE_LABELS[code as MilestoneCode] ?? code),
      cutoff: (kind, server) => l(`cutoff.${kind}`, server ?? kind),
      docStatus: (status, server) => l(`docStatus.${status}`, server ?? status),
      risk: (level) => l(`risk.level.${level}`, level),
      deadline: (kind) => l(`deadline.kind.${kind}`, kind),
      direction: (d) => l(`direction.${d}`, d),
      mode: (m) => l(`mode.${m}`, m),
    };
  }, [t]);
}
