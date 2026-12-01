/**
 * The shipment's status tracks (ADR 0071), a faithful port of the backend's pure machines
 * (`app/core/shipment_status.py` and `app/services/shipments/tracks.py`). The mock adapter uses them to refuse
 * the same moves the server refuses; screens use them for the change-status dialog (SHP-16), the four lanes in
 * the header (TrackLanes, plan §3.5) and the phase pill.
 *
 * ```
 * ops         planning → booked → cargo_ready → gated_in → sailed → arrived → delivered
 * documents   not_started → in_progress → approved → released
 * money       not_invoiced → invoiced → partly_paid → paid → realised (only when the pack realises)
 * regulatory  not_started → filed → cleared → post_shipment → complete      (+ not_applicable)
 * shipment    open ⇄ on_hold;  open/on_hold → cancelled (reason);  open → closed (all complete)
 * ```
 *
 * Derived moves never go backwards and may skip states; manual forward moves need the target's requirements;
 * manual backward moves need a reason and are refused while recorded facts still prove a later state.
 */
import type {
  DocumentsState,
  MilestoneCode,
  MoneyState,
  OpsState,
  ParallelTrack,
  RegulatoryState,
  RequirementStage,
  ShipmentPhase,
  ShipmentStage,
  ShipmentStatus,
  TradeDirection,
  Track,
  TrackChangeSource,
} from "../types";

export const PARALLEL_TRACKS: readonly ParallelTrack[] = ["ops", "documents", "money", "regulatory"];
export const ALL_TRACKS: readonly Track[] = [...PARALLEL_TRACKS, "shipment"];

export const OPS_STATES: readonly OpsState[] = ["planning", "booked", "cargo_ready", "gated_in", "sailed", "arrived", "delivered"];
export const DOCUMENTS_STATES: readonly DocumentsState[] = ["not_started", "in_progress", "approved", "released"];
export const MONEY_STATES: readonly MoneyState[] = ["not_invoiced", "invoiced", "partly_paid", "paid", "realised"];
export const REGULATORY_STATES: readonly RegulatoryState[] = ["not_started", "filed", "cleared", "post_shipment", "complete", "not_applicable"];
export const SHIPMENT_STATUSES: readonly ShipmentStatus[] = ["open", "on_hold", "closed", "cancelled"];

/** The main line of each track (regulatory's `not_applicable` is a side state). */
export const TRACK_PATHS: Record<Track, readonly string[]> = {
  ops: OPS_STATES,
  documents: DOCUMENTS_STATES,
  money: MONEY_STATES,
  regulatory: ["not_started", "filed", "cleared", "post_shipment", "complete"],
  shipment: SHIPMENT_STATUSES,
};

/** Every state a track can be in. */
export const TRACK_STATES: Record<Track, readonly string[]> = {
  ops: OPS_STATES,
  documents: DOCUMENTS_STATES,
  money: MONEY_STATES,
  regulatory: REGULATORY_STATES,
  shipment: SHIPMENT_STATUSES,
};

export const PHASES: readonly ShipmentPhase[] = ["planning", "pre_shipment", "in_transit", "post_shipment", "ready_to_close", "on_hold", "closed", "cancelled"];
/** Phases a shipment can be in while it's active (the board's default columns). */
export const ACTIVE_PHASES: readonly ShipmentPhase[] = ["planning", "pre_shipment", "in_transit", "post_shipment", "ready_to_close", "on_hold"];

const PRE_SHIPMENT_OPS = new Set<OpsState>(["booked", "cargo_ready", "gated_in"]);
/** Cut-offs matter until the cargo has sailed. */
export const BEFORE_SAILING_OPS = new Set<OpsState>(["planning", "booked", "cargo_ready", "gated_in"]);
const AFTER_ARRIVAL_OPS = new Set<OpsState>(["arrived", "delivered"]);
const CLEARED_OR_LATER = new Set<RegulatoryState>(["cleared", "post_shipment", "complete", "not_applicable"]);
const TERMINAL = new Set<ShipmentStatus>(["closed", "cancelled"]);

/** One shipment's stored track states. */
export interface TrackSnapshot {
  status: ShipmentStatus;
  ops: OpsState;
  documents: DocumentsState;
  money: MoneyState;
  regulatory: RegulatoryState;
  trade_direction: TradeDirection;
  /** The tenant's country pack realises proceeds for this trade direction (ADR 0045). */
  realisation_required: boolean;
}

export function stateOf(s: TrackSnapshot, track: Track): string {
  return track === "shipment" ? s.status : s[track];
}

export function position(track: Track, state: string): number {
  const path = TRACK_PATHS[track];
  const i = path.indexOf(state);
  return i === -1 ? path.length : i;
}

/** `state` is `wanted` or further along the track's main line. */
export function atLeast(track: Track, state: string, wanted: string): boolean {
  if (track === "regulatory" && state === "not_applicable") return true;
  return TRACK_PATHS[track].includes(state) && position(track, state) >= position(track, wanted);
}

export function isComplete(track: Track, state: string, realisationRequired: boolean): boolean {
  switch (track) {
    case "ops":
      return state === "delivered";
    case "documents":
      return state === "released";
    case "money":
      return state === "realised" || (state === "paid" && !realisationRequired);
    case "regulatory":
      return state === "complete" || state === "not_applicable";
    default:
      return state === "closed";
  }
}

export function completion(s: TrackSnapshot): Record<ParallelTrack, boolean> {
  return {
    ops: isComplete("ops", s.ops, s.realisation_required),
    documents: isComplete("documents", s.documents, s.realisation_required),
    money: isComplete("money", s.money, s.realisation_required),
    regulatory: isComplete("regulatory", s.regulatory, s.realisation_required),
  };
}

export function allComplete(s: TrackSnapshot): boolean {
  return Object.values(completion(s)).every(Boolean);
}

/** The board column: the shipment's status first, then how far the cargo is. */
export function phaseOf(s: TrackSnapshot): ShipmentPhase {
  if (s.status === "cancelled") return "cancelled";
  if (s.status === "closed") return "closed";
  if (s.status === "on_hold") return "on_hold";
  if (allComplete(s)) return "ready_to_close";
  if (s.ops === "planning") return "planning";
  if (PRE_SHIPMENT_OPS.has(s.ops)) return "pre_shipment";
  if (s.ops === "sailed") return "in_transit";
  return "post_shipment";
}

/** The required-documents checkpoint the shipment has reached (rule packs say which documents are due by when). */
export function checkpoint(s: TrackSnapshot): RequirementStage {
  if (AFTER_ARRIVAL_OPS.has(s.ops)) return s.documents === "released" ? "payment" : "arrived";
  if (s.ops === "sailed") return "at_sea";
  if (s.regulatory !== "not_started" && s.regulatory !== "not_applicable") return "customs";
  if (PRE_SHIPMENT_OPS.has(s.ops)) return s.documents === "not_started" ? "booking" : "docs";
  return "planning";
}

/** DEPRECATED alias the API still serves: the single stage the tracks correspond to. */
export function legacyStage(s: TrackSnapshot): ShipmentStage {
  if (s.status === "cancelled" || s.status === "closed" || s.status === "on_hold") return s.status;
  return checkpoint(s);
}

/* ---------------------------------------------------------------- requirements (stable codes) */

export const Requirement = {
  CARGO_LINES: "cargo_lines",
  CONFIRMED_BOOKING: "confirmed_booking",
  REASON: "reason",
  INVOICE: "invoice",
  PAYMENT: "payment",
  INVOICES_PAID: "invoices_paid",
  REALISATION: "realisation",
  INCENTIVE_CLAIMS: "incentive_claims",
  REALISATION_CERTIFICATE: "realisation_certificate",
  CUSTOMS_FILED: "customs:filed",
  CUSTOMS_CLEARED: "customs:cleared",
  BANK_LODGED: "bank:lodged",
  milestone: (code: MilestoneCode) => `milestone:${code}`,
  document: (code: string) => `document:${code}`,
  track: (track: Track, state: string) => `track:${track}:${state}`,
  complete: (track: Track) => `track:${track}:complete`,
  facts: (track: Track, state: string) => `facts:${track}:${state}`,
} as const;

/** Everything the machines look at (the coordinator gathers it under the row lock; the mock from its state). */
export interface TrackFacts {
  snapshot: TrackSnapshot;
  line_count: number;
  has_confirmed_booking: boolean;
  /** Milestones with an actual time. */
  milestones_done: ReadonlySet<MilestoneCode>;
  required_documents: number;
  documents_started: number;
  /** Mandatory required documents not approved or waived (codes). */
  documents_outstanding: readonly string[];
  /** …of those, the ones needed before customs. */
  pre_shipment_outstanding: readonly string[];
  invoices: number;
  invoices_with_payment: number;
  invoices_paid: number;
  realisations: number;
  realisations_complete: number;
  incentive_claims_open: number;
  transport_released: boolean;
  customs_filed: boolean;
  customs_cleared: boolean;
  documents_lodged: boolean;
}

export function emptyFacts(snapshot: TrackSnapshot): TrackFacts {
  return {
    snapshot,
    line_count: 0,
    has_confirmed_booking: false,
    milestones_done: new Set(),
    required_documents: 0,
    documents_started: 0,
    documents_outstanding: [],
    pre_shipment_outstanding: [],
    invoices: 0,
    invoices_with_payment: 0,
    invoices_paid: 0,
    realisations: 0,
    realisations_complete: 0,
    incentive_claims_open: 0,
    transport_released: false,
    customs_filed: false,
    customs_cleared: false,
    documents_lodged: false,
  };
}

export interface TrackMove {
  track: Track;
  from_state: string;
  to_state: string;
  source: TrackChangeSource;
  reason: string | null;
  evidence: string[];
}

export type TransitionErrorCode = "illegal_transition" | "guard_failed" | "shipment_on_hold";

/** A refused move. `code` and `missing` are what the API returns in a 409's `details`. */
export class TransitionError extends Error {
  constructor(
    readonly code: TransitionErrorCode,
    message: string,
    readonly missing: readonly string[] = [],
  ) {
    super(message);
    this.name = "TransitionError";
  }
}

const isExport = (s: TrackSnapshot) => s.trade_direction === "export";
const done = (f: TrackFacts, ...codes: MilestoneCode[]) => codes.some((c) => f.milestones_done.has(c));
const milestones = (f: TrackFacts, ...codes: MilestoneCode[]) => codes.filter((c) => f.milestones_done.has(c)).map(Requirement.milestone);
const clearanceOf = (s: TrackSnapshot): MilestoneCode => (isExport(s) ? "CUSTOMS_CLEARED" : "IMPORT_CLEARED");

function realised(f: TrackFacts): boolean {
  return f.snapshot.realisation_required && f.realisations > 0 && f.realisations_complete >= f.realisations && f.invoices > 0 && f.invoices_paid >= f.invoices;
}

/** Facts that directly show `state` (empty: none). */
function evidence(f: TrackFacts, track: Track, state: string): string[] {
  const s = f.snapshot;
  switch (track) {
    case "ops":
      switch (state) {
        case "booked":
          return f.has_confirmed_booking ? [Requirement.CONFIRMED_BOOKING] : [];
        case "cargo_ready":
          return milestones(f, "CARGO_READY", "STUFFED");
        case "gated_in":
          return milestones(f, "GATE_IN", "LOADED");
        case "sailed":
          return milestones(f, "SAILED");
        case "arrived":
          return milestones(f, "ARRIVED");
        case "delivered":
          return milestones(f, "DELIVERED");
      }
      return [];
    case "documents":
      switch (state) {
        case "in_progress":
          return f.documents_started > 0 ? ["documents_started"] : [];
        case "approved":
          return f.required_documents > 0 && f.documents_outstanding.length === 0 ? ["documents_approved"] : [];
        case "released": {
          const m = milestones(f, "DOCS_TO_BANK");
          if (m.length) return m;
          if (f.documents_lodged) return [Requirement.BANK_LODGED];
          return f.transport_released ? ["transport_document_released"] : [];
        }
      }
      return [];
    case "money":
      switch (state) {
        case "invoiced":
          return f.invoices > 0 ? [Requirement.INVOICE] : [];
        case "partly_paid":
          return f.invoices_with_payment > 0 ? [Requirement.PAYMENT] : [];
        case "paid":
          return f.invoices > 0 && f.invoices_paid >= f.invoices ? [Requirement.INVOICES_PAID] : [];
        case "realised":
          return realised(f) ? [Requirement.REALISATION] : [];
      }
      return [];
    case "regulatory": {
      const m = milestones(f, clearanceOf(s));
      const cleared = m.length ? m : f.customs_cleared ? [Requirement.CUSTOMS_CLEARED] : [];
      switch (state) {
        case "filed":
          return f.customs_filed ? [Requirement.CUSTOMS_FILED] : [];
        case "cleared":
          return cleared;
        case "post_shipment":
        case "complete":
          if (!cleared.length) return [];
          if (isExport(s) && !atLeast("ops", s.ops, "sailed")) return [];
          return [...cleared, Requirement.track("ops", "sailed")];
      }
      return [];
    }
    default:
      return [];
  }
}

/** Evidence of `state` or of any later state on the main line. */
function proven(f: TrackFacts, track: Track, state: string): string[] {
  const path = TRACK_PATHS[track];
  for (const later of path.slice(position(track, state))) {
    const found = evidence(f, track, later);
    if (found.length) return found;
  }
  return [];
}

/** What `track` still needs to enter `to` (empty: nothing). Reasons are checked apart. */
export function requirements(f: TrackFacts, track: Track, to: string): string[] {
  const s = f.snapshot;
  const missing: string[] = [];
  switch (track) {
    case "ops":
      if (to === "booked") {
        if (f.line_count < 1) missing.push(Requirement.CARGO_LINES);
        if (!f.has_confirmed_booking) missing.push(Requirement.CONFIRMED_BOOKING);
      } else if (to === "sailed") {
        if (!done(f, "SAILED")) missing.push(Requirement.milestone("SAILED"));
        if (isExport(s) && !CLEARED_OR_LATER.has(s.regulatory)) missing.push(Requirement.track("regulatory", "cleared"));
      } else if (to === "arrived") {
        if (!done(f, "ARRIVED")) missing.push(Requirement.milestone("ARRIVED"));
      } else if (to === "delivered") {
        if (!done(f, "ARRIVED", "DELIVERED")) missing.push(Requirement.milestone("ARRIVED"));
        if (!isExport(s) && !CLEARED_OR_LATER.has(s.regulatory)) missing.push(Requirement.track("regulatory", "cleared"));
      }
      break;
    case "documents":
      if (to === "approved" || to === "released") missing.push(...f.documents_outstanding.map(Requirement.document));
      if (to === "released" && isExport(s) && !atLeast("ops", s.ops, "sailed")) missing.push(Requirement.track("ops", "sailed"));
      break;
    case "money":
      missing.push(...moneyRequirements(f, to));
      break;
    case "regulatory":
      missing.push(...regulatoryRequirements(f, to));
      break;
  }
  return missing;
}

function moneyRequirements(f: TrackFacts, to: string): string[] {
  const s = f.snapshot;
  const missing: string[] = [];
  // Exports are receivables the payments module records; imports are payables a person moves.
  const recorded = isExport(s);
  if (recorded && (to === "invoiced" || to === "paid" || to === "realised") && f.invoices < 1) missing.push(Requirement.INVOICE);
  if (recorded && to === "partly_paid" && f.invoices_with_payment < 1) missing.push(Requirement.PAYMENT);
  const unpaid = f.invoices > 0 && f.invoices_paid < f.invoices;
  if (recorded && (to === "paid" || to === "realised") && unpaid) missing.push(Requirement.INVOICES_PAID);
  if (to === "realised" && !(f.realisations > 0 && f.realisations_complete >= f.realisations)) missing.push(Requirement.REALISATION);
  return missing;
}

function regulatoryRequirements(f: TrackFacts, to: string): string[] {
  const s = f.snapshot;
  if (to === "not_started" || to === "not_applicable") return [];
  const missing = f.pre_shipment_outstanding.map(Requirement.document);
  if (to === "filed") return missing;
  const clearance = clearanceOf(s);
  if (!done(f, clearance) && !f.customs_cleared) missing.push(Requirement.milestone(clearance));
  if (to === "cleared") return missing;
  if (isExport(s) && !atLeast("ops", s.ops, "sailed")) missing.push(Requirement.track("ops", "sailed"));
  if (to === "post_shipment") return missing;
  if (s.realisation_required && !atLeast("money", s.money, "realised")) missing.push(Requirement.track("money", "realised"));
  if (f.incentive_claims_open > 0) missing.push(Requirement.INCENTIVE_CLAIMS);
  return missing;
}

/** The states `track` can be in for this shipment (no `realised` where the pack doesn't realise). */
export function availableStates(f: TrackFacts, track: Track): readonly string[] {
  if (track === "money" && !f.snapshot.realisation_required) return TRACK_STATES.money.filter((st) => st !== "realised");
  return TRACK_STATES[track];
}

/** The furthest state the facts prove and whose requirements hold (else the first). */
export function supported(f: TrackFacts, track: Track): string {
  const available = availableStates(f, track);
  const path = TRACK_PATHS[track].filter((st) => available.includes(st));
  for (const state of [...path.slice(1)].reverse()) {
    if (proven(f, track, state).length && !requirements(f, track, state).length) return state;
  }
  return path[0];
}

export function withState(s: TrackSnapshot, track: Track, state: string): TrackSnapshot {
  if (track === "shipment") return { ...s, status: state as ShipmentStatus };
  return { ...s, [track]: state } as TrackSnapshot;
}

/** Forward moves the facts justify, across all four tracks, to a fixpoint. One move per track. */
export function derive(facts: TrackFacts): TrackMove[] {
  if (TERMINAL.has(facts.snapshot.status)) return [];
  const start = facts.snapshot;
  let current = facts;
  for (let i = 0; i < PARALLEL_TRACKS.length * 2; i++) {
    let changed = false;
    for (const track of PARALLEL_TRACKS) {
      const state = stateOf(current.snapshot, track);
      if (track === "regulatory" && state === "not_applicable") continue;
      const target = supported(current, track);
      if (position(track, target) > position(track, state)) {
        current = { ...current, snapshot: withState(current.snapshot, track, target) };
        changed = true;
      }
    }
    if (!changed) break;
  }
  const moves: TrackMove[] = [];
  for (const track of PARALLEL_TRACKS) {
    const before = stateOf(start, track);
    const after = stateOf(current.snapshot, track);
    if (before !== after) moves.push({ track, from_state: before, to_state: after, source: "derived", reason: null, evidence: proven(current, track, after) });
  }
  return moves;
}

export function applyMoves(s: TrackSnapshot, moves: readonly TrackMove[]): TrackSnapshot {
  return moves.reduce((acc, m) => withState(acc, m.track, m.to_state), s);
}

function clean(reason: string | null | undefined): string | null {
  const r = reason?.trim();
  return r ? r : null;
}

/** Plan a person's move, or throw a `TransitionError` saying why it can't happen. */
export function decide(f: TrackFacts, track: Track, to: string, reason?: string | null): TrackMove {
  if (track === "shipment") return decideStatus(f, to, reason);
  const s = f.snapshot;
  const current = stateOf(s, track);
  if (TERMINAL.has(s.status)) throw new TransitionError("illegal_transition", "This shipment is closed or cancelled and can't be changed.");
  if (!availableStates(f, track).includes(to)) throw new TransitionError("illegal_transition", illegalMessage(track, current, to));
  if (to === current) throw new TransitionError("illegal_transition", `This status is already ${trackStateLabel(track, to)}.`);
  if (s.status === "on_hold") throw new TransitionError("shipment_on_hold", "This shipment is on hold. Resume it before moving its status tracks.");
  const why = clean(reason);
  const side = "not_applicable";
  const path = TRACK_PATHS[track];
  const backward = path.includes(to) && path.includes(current) && position(track, to) < position(track, current);
  if ((backward || to === side || current === side) && why === null) {
    throw new TransitionError("guard_failed", "Give a reason for moving this status back or marking it not applicable.", [Requirement.REASON]);
  }
  if (to === side) return { track, from_state: current, to_state: to, source: "manual", reason: why, evidence: [] };
  if (backward) {
    const furthest = supported({ ...f, snapshot: withState(s, track, to) }, track);
    if (position(track, furthest) > position(track, to)) {
      const proof = [Requirement.facts(track, furthest)];
      throw new TransitionError("guard_failed", guardMessage(track, to, proof), proof);
    }
    return { track, from_state: current, to_state: to, source: "manual", reason: why, evidence: [] };
  }
  const missing = requirements(f, track, to);
  if (missing.length) throw new TransitionError("guard_failed", guardMessage(track, to, missing), missing);
  return { track, from_state: current, to_state: to, source: "manual", reason: why, evidence: [] };
}

const STATUS_TARGETS: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
  open: ["on_hold", "cancelled", "closed"],
  on_hold: ["open", "cancelled"],
  closed: [],
  cancelled: [],
};

function decideStatus(f: TrackFacts, to: string, reason?: string | null): TrackMove {
  const s = f.snapshot;
  const current = s.status;
  if (!(STATUS_TARGETS[current] as readonly string[]).includes(to)) throw new TransitionError("illegal_transition", illegalMessage("shipment", current, to));
  const why = clean(reason);
  if ((to === "on_hold" || to === "cancelled") && why === null) {
    throw new TransitionError("guard_failed", "Give a reason for putting this shipment on hold or cancelling it.", [Requirement.REASON]);
  }
  if (to === "closed") {
    let missing = (Object.entries(completion(s)) as [ParallelTrack, boolean][]).filter(([, ok]) => !ok).map(([t]) => Requirement.complete(t));
    if (missing.length) {
      missing = [...missing, ...obligations(f).filter((o) => !missing.includes(o))];
      throw new TransitionError("guard_failed", guardMessage("shipment", to, missing), missing);
    }
  }
  return { track: "shipment", from_state: current, to_state: to, source: "manual", reason: why, evidence: [] };
}

/** Post-shipment obligations still open (ADR 0105). */
export function obligations(f: TrackFacts): string[] {
  const s = f.snapshot;
  const out: string[] = [];
  if (isExport(s) && f.invoices > 0 && f.invoices_paid < f.invoices) out.push(Requirement.INVOICES_PAID);
  if (s.realisation_required) {
    if (f.realisations === 0) out.push(Requirement.REALISATION);
    else if (f.realisations_complete < f.realisations) out.push(Requirement.REALISATION_CERTIFICATE);
  }
  if (f.incentive_claims_open > 0) out.push(Requirement.INCENTIVE_CLAIMS);
  return out;
}

export interface TrackOption {
  track: Track;
  to: string;
  backward: boolean;
  needs_reason: boolean;
  missing: string[];
  /** Allowed now (nothing missing but, perhaps, the reason the dialog asks for). */
  allowed: boolean;
}

function needsReason(f: TrackFacts, track: Track, to: string): boolean {
  if (track === "shipment") return to === "on_hold" || to === "cancelled";
  const current = stateOf(f.snapshot, track);
  if (to === "not_applicable" || current === "not_applicable") return true;
  const path = TRACK_PATHS[track];
  return path.includes(to) && path.includes(current) && position(track, to) < position(track, current);
}

/** Every move the change-status dialog can offer, with what each still needs (the API's `transitions`). */
export function options(f: TrackFacts): TrackOption[] {
  const s = f.snapshot;
  if (TERMINAL.has(s.status)) return [];
  const out: TrackOption[] = [];
  for (const track of ALL_TRACKS) {
    const current = stateOf(s, track);
    for (const to of availableStates(f, track)) {
      if (to === current) continue;
      let missing: string[] = [];
      try {
        decide(f, track, to, "x");
      } catch (e) {
        if (!(e instanceof TransitionError) || e.code !== "guard_failed") continue;
        missing = [...e.missing];
      }
      const path = TRACK_PATHS[track];
      const backward = track !== "shipment" && path.includes(to) && path.includes(current) && position(track, to) < position(track, current);
      const nr = needsReason(f, track, to);
      out.push({ track, to, backward, needs_reason: nr, missing, allowed: missing.length === 0 || (missing.length === 1 && missing[0] === Requirement.REASON) });
    }
  }
  return out;
}

/* ---------------------------------------------------------------- labels (the backend's English copy) */

export const TRACK_LABELS: Record<Track, string> = { ops: "Operations", documents: "Documents", money: "Money", regulatory: "Regulatory", shipment: "Shipment" };

export const TRACK_STATE_LABELS: Record<Track, Record<string, string>> = {
  ops: { planning: "Planning", booked: "Booked", cargo_ready: "Cargo ready", gated_in: "Gated in", sailed: "Sailed", arrived: "Arrived", delivered: "Delivered" },
  documents: { not_started: "Not started", in_progress: "In progress", approved: "Approved", released: "Released" },
  money: { not_invoiced: "Not invoiced", invoiced: "Invoiced", partly_paid: "Partly paid", paid: "Paid", realised: "Realised" },
  regulatory: { not_started: "Not started", filed: "Declaration filed", cleared: "Cleared", post_shipment: "Post-shipment pending", complete: "Complete", not_applicable: "Not applicable" },
  shipment: { open: "Open", on_hold: "On hold", closed: "Closed", cancelled: "Cancelled" },
};

export const PHASE_LABELS: Record<ShipmentPhase, string> = {
  planning: "Planning",
  pre_shipment: "Pre-shipment",
  in_transit: "In transit",
  post_shipment: "Post-shipment",
  ready_to_close: "Ready to close",
  on_hold: "On hold",
  closed: "Closed",
  cancelled: "Cancelled",
};

export const MILESTONE_LABELS: Record<MilestoneCode, string> = {
  CARGO_READY: "Cargo ready",
  EMPTY_PICKUP: "Empty container picked up",
  STUFFED: "Container stuffed",
  SI_SUBMITTED: "Shipping instructions sent",
  VGM_SUBMITTED: "VGM submitted",
  DG_SUBMITTED: "DG declaration submitted",
  DOCS_SUBMITTED: "Documents submitted",
  GATE_IN: "Gated in at port",
  CUSTOMS_CLEARED: "Cleared by customs",
  LOADED: "Loaded on vessel",
  SAILED: "Sailed",
  TRANSHIPMENT: "Transhipment",
  ARRIVED: "Arrived",
  DISCHARGED: "Discharged",
  IMPORT_CLEARED: "Cleared for import",
  DELIVERED: "Delivered",
  DOCS_TO_BANK: "Documents sent to bank",
  PAYMENT_RECEIVED: "Payment received",
};

const REQUIREMENT_LABELS: Record<string, string> = {
  cargo_lines: "at least one cargo line",
  confirmed_booking: "a confirmed booking",
  reason: "a reason",
  invoice: "an invoice for this shipment",
  payment: "a payment matched to its invoices",
  invoices_paid: "every invoice paid",
  realisation: "the realisation of every payment recorded",
  incentive_claims: "its incentive claims settled",
  realisation_certificate: "the realisation certificate of every payment recorded",
  "customs:filed": "a customs declaration filed",
  "customs:cleared": "customs clearance recorded on the declaration",
  "bank:lodged": "the documents lodged with a bank",
};

export function trackStateLabel(track: Track, state: string): string {
  return TRACK_STATE_LABELS[track]?.[state] ?? state;
}

/** People-readable text for a requirement code (the API's `missing_labels`). Document names come from `docName`. */
export function requirementLabel(code: string, docName: (code: string) => string = (c) => c): string {
  const [kind, a = "", b = ""] = code.split(":");
  if (kind === "document") return `the ${docName(code.slice("document:".length))} approved or waived`;
  if (kind === "milestone") return `the milestone "${MILESTONE_LABELS[a as MilestoneCode] ?? a}"`;
  if (kind === "track") return b === "complete" ? `${TRACK_LABELS[a as Track] ?? a} complete` : `${TRACK_LABELS[a as Track] ?? a} at ${trackStateLabel(a as Track, b)} or later`;
  if (kind === "facts") return `the recorded facts corrected first (they show ${TRACK_LABELS[a as Track] ?? a} at ${trackStateLabel(a as Track, b)})`;
  return REQUIREMENT_LABELS[code] ?? code;
}

function illegalMessage(track: Track, from: string, to: string): string {
  return `${TRACK_LABELS[track]} can't move from ${trackStateLabel(track, from)} to ${trackStateLabel(track, to)}.`;
}

export function guardMessage(track: Track, to: string, missing: readonly string[], docName?: (code: string) => string): string {
  return `To move ${TRACK_LABELS[track]} to ${trackStateLabel(track, to)} this shipment needs ${missing.map((m) => requirementLabel(m, docName)).join(", ")}.`;
}

/** Parse a requirement code into its parts, for screens that link each one to where it is fixed. */
export type ParsedRequirement =
  | { kind: "document"; code: string }
  | { kind: "milestone"; code: MilestoneCode }
  | { kind: "track"; track: Track; state: string | "complete" }
  | { kind: "facts"; track: Track; state: string }
  | { kind: "simple"; code: string };

export function parseRequirement(code: string): ParsedRequirement {
  const [kind, a = "", b = ""] = code.split(":");
  if (kind === "document") return { kind: "document", code: code.slice("document:".length) };
  if (kind === "milestone") return { kind: "milestone", code: a as MilestoneCode };
  if (kind === "track") return { kind: "track", track: a as Track, state: b };
  if (kind === "facts") return { kind: "facts", track: a as Track, state: b };
  return { kind: "simple", code };
}
