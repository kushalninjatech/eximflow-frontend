/**
 * View models: API shapes → what the screens draw. TrackLanes (plan §3.5: four labelled lanes with step pips,
 * the phase pill leading), list rows and board cards, the record header's key facts, and the tab counts.
 * Labels are the API's own (`tracks.ops.label`, `phase_label`); screens translate codes via the `shipments`
 * catalogue when they need to.
 */
import type { Tone } from "@/lib/api/core/types";
import type {
  ParallelTrack,
  RiskLevel,
  RiskReason,
  ShipmentDetail,
  ShipmentPhase,
  ShipmentRow,
  ShipmentSummary,
  ShipmentTracks,
  TransitionOption,
} from "../types";
import { PARALLEL_TRACKS, PHASE_LABELS, TRACK_LABELS, TRACK_PATHS, TRACK_STATE_LABELS, isComplete, position } from "./tracks";

/* ---------------- TrackLanes ---------------- */

export type PipState = "done" | "current" | "todo" | "skipped";

export interface LanePip {
  state: string;
  label: string;
  pip: PipState;
}

export interface Lane {
  track: ParallelTrack;
  label: string;
  state: string;
  state_label: string;
  complete: boolean;
  since: string;
  /** 0..1 along the main line. */
  progress: number;
  /** Colour = meaning: block (moved back / on hold), warn (not applicable), ok (complete), neutral otherwise. */
  tone: Tone;
  pips: LanePip[];
}

/**
 * The four lanes for a shipment. `realisationRequired` hides `realised` on the money lane where the pack
 * doesn't realise proceeds; `not_applicable` regulatory shows every pip as skipped.
 */
export function trackLanes(tracks: ShipmentTracks, opts: { realisationRequired?: boolean; onHold?: boolean } = {}): Lane[] {
  return PARALLEL_TRACKS.map((track) => {
    const t = tracks[track];
    const path = TRACK_PATHS[track].filter((s) => !(track === "money" && s === "realised" && opts.realisationRequired === false));
    const side = track === "regulatory" && t.state === "not_applicable";
    const at = position(track, t.state);
    const pips: LanePip[] = path.map((s, i) => ({
      state: s,
      label: TRACK_STATE_LABELS[track][s] ?? s,
      pip: side ? "skipped" : i < at ? "done" : i === at ? (t.complete ? "done" : "current") : "todo",
    }));
    const progress = side ? 1 : path.length > 1 ? Math.min(1, at / (path.length - 1)) : 1;
    const tone: Tone = opts.onHold ? "warn" : side ? "neutral" : t.complete ? "ok" : "neutral";
    return { track, label: TRACK_LABELS[track], state: t.state, state_label: t.label, complete: t.complete, since: t.since, progress, tone, pips };
  });
}

/** Whether every lane is complete (the shipment can close). */
export function lanesComplete(tracks: ShipmentTracks, realisationRequired: boolean): boolean {
  return PARALLEL_TRACKS.every((t) => isComplete(t, tracks[t].state, realisationRequired));
}

/* ---------------- phase pill and risk ---------------- */

export const PHASE_TONE: Record<ShipmentPhase, Tone> = {
  planning: "neutral",
  pre_shipment: "info",
  in_transit: "info",
  post_shipment: "info",
  ready_to_close: "ok",
  on_hold: "warn",
  closed: "neutral",
  cancelled: "neutral",
};

export const RISK_TONE: Record<RiskLevel, Tone> = { blocking: "block", watch: "warn", on_track: "ok" };

export function phasePill(phase: ShipmentPhase, label?: string): { label: string; tone: Tone } {
  return { label: label ?? PHASE_LABELS[phase], tone: PHASE_TONE[phase] };
}

/** The reason to lead with (worst first, as the API orders them). */
export function leadReason(reasons: readonly RiskReason[]): RiskReason | null {
  return reasons[0] ?? null;
}

/* ---------------- route ---------------- */

/** "INNSA → DEHAM" with names when known. */
export function routeLabel(s: { pol: string | null; pod: string | null; pol_name?: string | null; pod_name?: string | null }): string {
  const a = s.pol_name ?? s.pol ?? "Not stated";
  const b = s.pod_name ?? s.pod ?? "Not stated";
  return `${a} → ${b}`;
}

/** Vessel and voyage, or null before booking. */
export function vesselLabel(s: { vessel_name: string | null; voyage_no: string | null }): string | null {
  if (!s.vessel_name) return null;
  return s.voyage_no ? `${s.vessel_name} ${s.voyage_no}` : s.vessel_name;
}

/** 0..1 of the sea leg from ETD to ETA at `now` (0 before sailing, 1 after arrival). */
export function voyageProgress(s: { etd: string | null; eta: string | null }, now: number = Date.now()): number | null {
  if (!s.etd || !s.eta) return null;
  const a = Date.parse(s.etd);
  const b = Date.parse(s.eta);
  if (!(b > a)) return null;
  return Math.min(1, Math.max(0, (now - a) / (b - a)));
}

/* ---------------- list row / board card ---------------- */

export interface ShipmentCardVM {
  id: string;
  ref: string;
  href: string;
  customer: string;
  direction: ShipmentRow["trade_direction"];
  route: string;
  vessel: string | null;
  phase: { label: string; tone: Tone };
  risk: { level: RiskLevel; tone: Tone; reason: string | null };
  lanes: Lane[];
  value: { amount: string; currency: string } | null;
  etd: string | null;
  eta: string | null;
  progress: number | null;
  version: number;
}

export function toCard(r: ShipmentRow, now: number = Date.now()): ShipmentCardVM {
  return {
    id: r.id,
    ref: r.ref,
    href: `/shipments/${r.ref}`,
    customer: r.customer_name ?? "Not stated",
    direction: r.trade_direction,
    route: routeLabel(r),
    vessel: vesselLabel(r),
    phase: phasePill(r.phase),
    risk: { level: r.risk_level, tone: RISK_TONE[r.risk_level], reason: leadReason(r.risk_reasons)?.message ?? null },
    lanes: trackLanes(r.tracks, { onHold: r.status === "on_hold" }),
    value: r.value_amount && r.value_currency ? { amount: r.value_amount, currency: r.value_currency } : null,
    etd: r.etd,
    eta: r.eta,
    progress: r.phase === "in_transit" ? voyageProgress(r, now) : null,
    version: r.version,
  };
}

/* ---------------- record header (SHP-03) ---------------- */

export interface HeaderVM {
  ref: string;
  customer: string;
  route: string;
  vessel: string | null;
  phase: { label: string; tone: Tone };
  lanes: Lane[];
  risk: { level: RiskLevel; tone: Tone; reasons: RiskReason[] };
  facts: { etd: string | null; eta: string | null; value: { amount: string; currency: string } | null; rollovers: number; booking: string | null };
  documentsPercent: number;
  /** The next step to offer as the primary action: the first allowed forward move. */
  nextMove: TransitionOption | null;
  readOnly: boolean;
}

/** Forward moves in track order, allowed ones first (for the primary action and the change-status dialog). */
export function sortedMoves(transitions: readonly TransitionOption[]): TransitionOption[] {
  const order = ["ops", "documents", "money", "regulatory", "shipment"];
  return [...transitions].sort((a, b) => Number(b.allowed) - Number(a.allowed) || order.indexOf(a.track) - order.indexOf(b.track) || Number(a.backward) - Number(b.backward));
}

export function headerVM(d: ShipmentDetail, s?: ShipmentSummary | null): HeaderVM {
  const next = sortedMoves(d.transitions).find((t) => t.allowed && !t.backward && t.track !== "shipment" && !t.needs_reason) ?? null;
  return {
    ref: d.ref,
    customer: d.customer_name ?? "Not stated",
    route: routeLabel({ pol: d.pol, pod: d.pod, pol_name: s?.pol_name, pod_name: s?.pod_name }),
    vessel: d.current_booking ? vesselLabel(d.current_booking) : null,
    phase: phasePill(d.phase, d.phase_label),
    lanes: trackLanes(d.tracks, { onHold: d.status === "on_hold" }),
    risk: { level: d.risk_level, tone: RISK_TONE[d.risk_level], reasons: d.risk_reasons },
    facts: {
      etd: d.etd,
      eta: d.eta,
      value: d.value_amount && d.value_currency ? { amount: d.value_amount, currency: d.value_currency } : null,
      rollovers: s?.rollovers ?? d.bookings.reduce((n, b) => n + (b.rollovers?.length ?? 0), 0),
      booking: d.current_booking?.booking_number ?? null,
    },
    documentsPercent: s?.documents.percent_complete ?? 0,
    nextMove: next,
    readOnly: d.status === "closed" || d.status === "cancelled",
  };
}

/* ---------------- tabs (SHP-03a–m, 19) ---------------- */

export type ShipmentTab =
  | "plan"
  | "parties"
  | "cargo"
  | "booking"
  | "containers"
  | "documents"
  | "customs"
  | "tracking"
  | "money"
  | "compliance"
  | "tasks"
  | "messages"
  | "history"
  | "freight";

/** Tab → route segment and screen id. Plan is the record's index route. */
export const SHIPMENT_TABS: readonly { tab: ShipmentTab; segment: string; screen: string; importOnly?: boolean; exportOnly?: boolean }[] = [
  { tab: "plan", segment: "", screen: "SHP-03a" },
  { tab: "parties", segment: "parties", screen: "SHP-03b" },
  { tab: "cargo", segment: "cargo", screen: "SHP-03c" },
  { tab: "booking", segment: "booking", screen: "SHP-03d" },
  { tab: "containers", segment: "containers", screen: "SHP-03e" },
  { tab: "documents", segment: "documents", screen: "SHP-03f" },
  { tab: "customs", segment: "customs", screen: "SHP-03g" },
  { tab: "tracking", segment: "tracking", screen: "SHP-03h" },
  { tab: "freight", segment: "freight", screen: "SHP-19" },
  { tab: "money", segment: "money", screen: "SHP-03i" },
  { tab: "compliance", segment: "compliance", screen: "SHP-03j", exportOnly: true },
  { tab: "tasks", segment: "tasks", screen: "SHP-03k" },
  { tab: "messages", segment: "messages", screen: "SHP-03l" },
  { tab: "history", segment: "history", screen: "SHP-03m" },
];

export function tabHref(id: string, tab: ShipmentTab): string {
  const seg = SHIPMENT_TABS.find((t) => t.tab === tab)?.segment ?? "";
  return seg ? `/shipments/${id}/${seg}` : `/shipments/${id}`;
}

/** The tab a pathname shows (`/shipments/x/cargo` → "cargo"). */
export function tabOfPath(pathname: string): ShipmentTab {
  const seg = pathname.split("/")[3] ?? "";
  return SHIPMENT_TABS.find((t) => t.segment === seg)?.tab ?? "plan";
}

/** Tabs for a shipment: imports (SHP-23) have no realisation/incentives tab (the pack decides post-shipment work). */
export function tabsFor(direction: ShipmentRow["trade_direction"]): ShipmentTab[] {
  return SHIPMENT_TABS.filter((t) => !(t.exportOnly && direction === "import") && !(t.importOnly && direction === "export")).map((t) => t.tab);
}

export interface TabCounts {
  cargo: number;
  containers: number;
  documents: string;
  tasks: number;
  milestones: number;
}

export function tabCounts(d: ShipmentDetail, s?: ShipmentSummary | null): TabCounts {
  return {
    cargo: d.lines.length,
    containers: d.containers.length,
    documents: s ? `${s.documents.approved + s.documents.waived}/${s.documents.required}` : "",
    tasks: s?.open_tasks ?? d.open_tasks.length,
    milestones: d.milestones.filter((m) => m.actual_at).length,
  };
}
