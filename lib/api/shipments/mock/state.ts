/**
 * In-memory state of the shipments demo and the rules every mock write goes through — the coordinator's job on
 * the backend (ADR 0071): after each change the tracks are re-derived from the recorded facts, the risk is
 * re-assessed, the value follows the lines, the version goes up, history and the activity feed get a line, and
 * a live event goes out.
 *
 * Other mock modules (the bookings/containers module, customs, money) can read and change a shipment through
 * `mutateShipment` so the tracks move with their facts.
 */
import { mockError, mockNotFound } from "@/lib/api/core/mock";
import { versionOf } from "@/lib/api/core/etag";
import { emitMockStreamEvent } from "@/lib/api/stream/mock";
import { DEMO_IDENTITIES, currentDemo, type DemoIdentity } from "@/lib/auth/demo";
import { ROLE_PERMISSIONS, type Permission } from "@/lib/permissions-map";
import {
  TRACK_STATE_LABELS,
  applyMoves,
  assessRisk,
  completion,
  derive,
  emptyFacts,
  etaDelayHours,
  legacyStage,
  options,
  outstanding,
  outstandingForCustoms,
  phaseOf,
  requirementLabel,
  shipmentValue,
  type TrackFacts,
  type TrackMove,
  type TrackSnapshot,
} from "../logic";
import type {
  Booking,
  CommunicationEntry,
  Container,
  CustomsDeclaration,
  CustomsJob,
  FreightQuote,
  FreeTime,
  Incentive,
  InlandTrip,
  Invoice,
  Milestone,
  ProductCategory,
  Realisation,
  RequiredDocument,
  ShareLink,
  Shipment,
  ShipmentCost,
  ShipmentDetail,
  ShipmentDocument,
  ShipmentException,
  ShipmentLine,
  ShipmentTracks,
  Task,
  TimelineItem,
  TrackChange,
  TrackingEvent,
  TrackingSubscription,
  TransitionOption,
  VesselPosition,
} from "../types";
import { CUSTOMER_NAMES, DOCUMENT_TYPES, PORTS, seedShipments } from "./fixtures";
import { newId } from "./ids";

/* ---------------- shape ---------------- */

/** One shipment and everything that hangs off it. */
export interface ShipmentRecord {
  row: Shipment;
  lines: ShipmentLine[];
  bookings: Booking[];
  containers: Container[];
  milestones: Milestone[];
  requirements: RequiredDocument[];
  requirements_computed_at: string | null;
  rules_source: string | null;
  track_changes: TrackChange[];
  activity: TimelineItem[];
  exceptions: ShipmentException[];
  subscriptions: TrackingSubscription[];
  tracking_events: TrackingEvent[];
  positions: VesselPosition[];
  free_time: FreeTime[];
  trips: InlandTrip[];
  costs: ShipmentCost[];
  /** Facts other modules record (transport document, bank lodgement, packing list, document checks). */
  flags: {
    transport_document: { id: string; number: string | null; status: "draft" | "draft_approved" | "issued" | "released" } | null;
    documents_lodged: boolean;
    packing_list_status: "draft" | "final" | null;
    dg: { un: string; class: string; packing_group: string | null } | null;
    cargo_category: ProductCategory | null;
  };
}

/** Records owned by other modules that the shipment reads (their mocks take over when they register). */
export interface RelatedState {
  tasks: Task[];
  messages: (CommunicationEntry & { shipment_id: string })[];
  invoices: Invoice[];
  realisations: Realisation[];
  incentives: Incentive[];
  declarations: CustomsDeclaration[];
  customs_jobs: CustomsJob[];
  documents: ShipmentDocument[];
}

export interface PendingApproval {
  id: string;
  kind: "select_quote" | "request_booking" | "request_quotes" | "recovery_messages";
  shipment_id: string | null;
  subject_id: string;
  created_at: string;
  summary: string;
}

export interface ShipmentsDb {
  shipments: Map<string, ShipmentRecord>;
  related: RelatedState;
  quotes: FreightQuote[];
  share_links: ShareLink[];
  approvals: PendingApproval[];
  /** Next running number per prefix (EXP, IMP). */
  counters: Record<string, number>;
  /** The list page's remembered layout when the view-preferences module hasn't registered its mock. */
  viewPreference: import("../types").ViewPreference | null;
}

let db: ShipmentsDb | null = null;

export function shipmentsDb(): ShipmentsDb {
  if (!db) {
    const seed = seedShipments();
    db = { shipments: new Map(seed.records.map((r) => [r.row.id, r])), related: seed.related, quotes: seed.quotes, share_links: seed.shareLinks, approvals: [], counters: { EXP: 440, IMP: 60 }, viewPreference: null };
    for (const r of db.shipments.values()) recompute(r, { seed: true });
    for (const st of seed.statuses) {
      const r = db.shipments.get(st.id);
      if (!r) continue;
      applyTrackMoves(r, [{ track: "shipment", from_state: r.row.status, to_state: st.to, source: "manual", reason: st.reason, evidence: [] }], { seed: true });
      r.track_changes[0].at = new Date(Date.now() - 2 * 86_400_000).toISOString();
      r.row.status_since = r.track_changes[0].at;
      recompute(r, { seed: true });
    }
  }
  return db;
}

/** Tests: back to the fixtures. */
export function resetShipmentsMock(): void {
  db = null;
  actorOverride = null;
}

/* ---------------- who is acting ---------------- */

let actorOverride: DemoIdentity | null = null;

/** Tests: act as another demo member (null: whoever is signed in, else the owner). */
export function setShipmentsMockActor(identity: DemoIdentity | null): void {
  actorOverride = identity;
}

export function mockActor(): DemoIdentity {
  return actorOverride ?? currentDemo()?.identity ?? DEMO_IDENTITIES.demo_owner;
}

export function actorCan(permission: Permission): boolean {
  return ROLE_PERMISSIONS[mockActor().role].includes(permission);
}

/** 403 unless the acting person has `permission`. */
export function requirePermission(permission: Permission): void {
  if (!actorCan(permission)) throw mockError(403, "Your role doesn't allow this.", { code: "forbidden", permission }, "Forbidden");
}

/* ---------------- reads ---------------- */

export function recordOf(id: string): ShipmentRecord {
  const r = shipmentsDb().shipments.get(id);
  if (!r || (r.row as Shipment & { archived_at?: string | null }).archived_at) mockNotFound("Shipment");
  return r;
}

export function allRecords(): ShipmentRecord[] {
  return [...shipmentsDb().shipments.values()];
}

/** The shipment record by reference (EXP-0418), for links from other modules. */
export function recordByRef(ref: string): ShipmentRecord | null {
  return allRecords().find((r) => r.row.ref.toLowerCase() === ref.toLowerCase()) ?? null;
}

/* ---------------- facts → tracks ---------------- */

const OPEN_CLAIMS = new Set<Incentive["status"]>(["eligible", "blocked", "claimed", "sanctioned"]);

export function snapshotOf(row: Shipment): TrackSnapshot {
  return {
    status: row.status,
    ops: row.tracks.ops.state,
    documents: row.tracks.documents.state,
    money: row.tracks.money.state,
    regulatory: row.tracks.regulatory.state,
    trade_direction: row.trade_direction,
    // The demo workspace's pack (India) realises export proceeds; imports don't (ADR 0045).
    realisation_required: row.trade_direction === "export",
  };
}

export function factsOf(r: ShipmentRecord): TrackFacts {
  const rel = shipmentsDb().related;
  const id = r.row.id;
  const invoices = rel.invoices.filter((i) => i.shipment_id === id && i.status !== "cancelled" && i.status !== "draft" && i.kind === "commercial");
  const realisations = rel.realisations.filter((x) => x.shipment_id === id && x.status !== "cancelled");
  const declarations = rel.declarations.filter((d) => d.shipment_id === id && d.trade_direction === r.row.trade_direction && d.status !== "cancelled");
  const booking = r.bookings.find((b) => b.is_current);
  return {
    ...emptyFacts(snapshotOf(r.row)),
    line_count: r.lines.length,
    has_confirmed_booking: booking?.status === "confirmed" || booking?.status === "completed",
    milestones_done: new Set(r.milestones.filter((m) => m.actual_at).map((m) => m.code)),
    required_documents: r.requirements.length,
    documents_started: r.requirements.filter((d) => d.status !== "missing").length,
    documents_outstanding: outstanding(r.requirements),
    pre_shipment_outstanding: outstandingForCustoms(r.requirements),
    invoices: invoices.length,
    invoices_with_payment: invoices.filter((i) => i.settled_amount && Number(i.settled_amount) > 0).length,
    invoices_paid: invoices.filter((i) => i.status === "paid").length,
    realisations: realisations.length,
    realisations_complete: realisations.filter((x) => x.status === "complete").length,
    incentive_claims_open: rel.incentives.filter((x) => x.shipment_id === id && OPEN_CLAIMS.has(x.status)).length,
    transport_released: r.flags.transport_document?.status === "released",
    customs_filed: declarations.some((d) => d.status !== "draft"),
    customs_cleared: declarations.some((d) => d.status === "cleared" || d.status === "completed"),
    documents_lodged: r.flags.documents_lodged,
  };
}

const docName = (code: string) => DOCUMENT_TYPES[code] ?? code;

/** The change-status dialog's options in the API's shape (with people-readable `missing_labels`). */
export function transitionsOf(r: ShipmentRecord): TransitionOption[] {
  return options(factsOf(r)).map((o) => ({ track: o.track, to: o.to, label: TRACK_STATE_LABELS[o.track][o.to] ?? o.to, allowed: o.allowed, backward: o.backward, needs_reason: o.needs_reason, missing: o.missing, missing_labels: o.missing.map((m) => requirementLabel(m, docName)) }));
}

function tracksFrom(s: TrackSnapshot, before: ShipmentTracks, at: string): ShipmentTracks {
  const done = completion(s);
  const lane = <K extends keyof ShipmentTracks>(t: K): ShipmentTracks[K] =>
    ({ state: s[t], label: TRACK_STATE_LABELS[t][s[t]], complete: done[t], since: before[t].state === s[t] ? before[t].since : at }) as unknown as ShipmentTracks[K];
  return { ops: lane("ops"), documents: lane("documents"), money: lane("money"), regulatory: lane("regulatory") };
}

function evidenceTime(r: ShipmentRecord, move: TrackMove, fallback: string): string {
  for (const e of move.evidence) {
    if (e.startsWith("milestone:")) {
      const m = r.milestones.find((x) => x.code === e.slice("milestone:".length));
      if (m?.actual_at) return m.actual_at;
    }
    if (e === "confirmed_booking") {
      const b = r.bookings.find((x) => x.is_current);
      if (b?.confirmed_at) return b.confirmed_at;
    }
  }
  return fallback;
}

/** Apply track moves to the row and write them to history (and the activity feed). */
export function applyTrackMoves(r: ShipmentRecord, moves: readonly TrackMove[], opts: { at?: string; seed?: boolean } = {}): void {
  if (!moves.length) return;
  const actor = mockActor();
  for (const m of moves) {
    const at = opts.seed ? evidenceTime(r, m, r.row.created_at) : (opts.at ?? new Date().toISOString());
    const before = snapshotOf(r.row);
    const after = applyMoves(before, [m]);
    if (m.track === "shipment") {
      r.row.status = after.status;
      r.row.status_since = at;
      if (after.status === "on_hold") r.row.hold_reason = m.reason;
      if (after.status === "open") r.row.hold_reason = null;
      if (after.status === "cancelled") r.row.cancel_reason = m.reason;
    }
    r.row.tracks = tracksFrom(after, r.row.tracks, at);
    r.track_changes.unshift({
      id: newId("trk"),
      track: m.track,
      from_state: m.from_state,
      to_state: m.to_state,
      from_label: TRACK_STATE_LABELS[m.track][m.from_state] ?? m.from_state,
      to_label: TRACK_STATE_LABELS[m.track][m.to_state] ?? m.to_state,
      source: m.source,
      reason: m.reason,
      evidence: m.evidence,
      proposal: m.source === "derived" ? "shipment.tracks_updated" : "shipment.track_changed",
      actor_type: m.source === "derived" ? "system" : "human",
      actor_id: m.source === "derived" ? null : actor.userId,
      at,
    });
    r.activity.unshift({ at, kind: "track", type: m.track === "shipment" ? "shipment.status_changed" : m.source === "derived" ? "shipment.tracks_updated" : "shipment.track_changed", label: `${TRACK_STATE_LABELS[m.track][m.from_state]} → ${TRACK_STATE_LABELS[m.track][m.to_state]}`, actor_type: m.source === "derived" ? "system" : "human", payload: { track: m.track, from: m.from_state, to: m.to_state, reason: m.reason } });
  }
}

/** Derive tracks from facts, then phase, stage, risk and value — after every change (and once at seed). */
export function recompute(r: ShipmentRecord, opts: { seed?: boolean; at?: string } = {}): TrackMove[] {
  const moves = derive(factsOf(r));
  applyTrackMoves(r, moves, opts);
  const s = snapshotOf(r.row);
  r.row.phase = phaseOf(s);
  r.row.stage = legacyStage(s);
  if (r.lines.length) Object.assign(r.row, shipmentValue(r.lines));
  const booking = r.bookings.find((b) => b.is_current && b.status !== "cancelled");
  if (booking?.etd) r.row.etd = booking.etd;
  const arrived = r.milestones.find((m) => m.code === "ARRIVED");
  if (arrived?.planned_at && !arrived.actual_at) r.row.eta = arrived.planned_at;
  const rel = shipmentsDb().related;
  const now = Date.now();
  const overdueInvoice = rel.invoices.some((i) => i.shipment_id === r.row.id && i.days_overdue > 0 && (i.status === "open" || i.status === "partially_paid"));
  r.row.payment_overdue = overdueInvoice;
  const risk = assessRisk({
    now,
    ops: s.ops,
    status: s.status,
    etd: r.row.etd,
    has_confirmed_booking: !!booking && booking.status === "confirmed",
    cutoffs: cutoffsOf(r),
    overdue_tasks: rel.tasks.filter((t) => t.subject_id === r.row.id && !t.archived_at && t.due_at && Date.parse(t.due_at) < now && t.status !== "done" && t.status !== "cancelled").length,
    open_blocking_discrepancies: r.row.open_blocking_discrepancies,
    payment_overdue: overdueInvoice,
    tracking_delay_hours: etaDelayHours(arrived),
  });
  r.row.risk_level = risk.level;
  r.row.risk_reasons = risk.reasons;
  r.row.risk_computed_at = new Date(now).toISOString();
  return moves;
}

/** Cut-offs of the current booking (CutoffRead), done when the matching milestone happened. */
export function cutoffsOf(r: ShipmentRecord): { kind: "si" | "vgm" | "dg" | "cy" | "doc"; at: string; done: boolean; label: string }[] {
  const b = r.bookings.find((x) => x.is_current && x.status !== "cancelled");
  if (!b) return [];
  const happened = (code: Milestone["code"]) => r.milestones.some((m) => m.code === code && m.actual_at);
  // Once the cargo is on board, every cut-off was met (on an import the supplier's side filed them; we only see the sailing).
  const onBoard = happened("LOADED") || happened("SAILED");
  const done = (code: Milestone["code"]) => onBoard || happened(code);
  const out: { kind: "si" | "vgm" | "dg" | "cy" | "doc"; at: string; done: boolean; label: string }[] = [];
  if (b.si_cutoff) out.push({ kind: "si", at: b.si_cutoff, done: done("SI_SUBMITTED"), label: "SI cut-off" });
  if (b.vgm_cutoff) out.push({ kind: "vgm", at: b.vgm_cutoff, done: done("VGM_SUBMITTED"), label: "VGM cut-off" });
  if (b.dg_cutoff) out.push({ kind: "dg", at: b.dg_cutoff, done: done("DG_SUBMITTED"), label: "DG cut-off" });
  if (b.cy_cutoff) out.push({ kind: "cy", at: b.cy_cutoff, done: done("GATE_IN") || done("LOADED"), label: "Gate-in cut-off" });
  if (b.doc_cutoff) out.push({ kind: "doc", at: b.doc_cutoff, done: done("DOCS_SUBMITTED"), label: "Documents cut-off" });
  return out.sort((a, c) => Date.parse(a.at) - Date.parse(c.at));
}

/* ---------------- writes ---------------- */

/** 412 when `ifMatch` (an ETag or a version) isn't the shipment's current version. Missing is allowed in mock. */
export function checkVersion(r: ShipmentRecord, ifMatch?: string | number | null): void {
  if (ifMatch === undefined || ifMatch === null || ifMatch === "") return;
  const expected = typeof ifMatch === "number" ? ifMatch : versionOf(ifMatch);
  if (expected !== r.row.version) {
    throw mockError(412, "Someone changed this record after you loaded it. Reload and try again.", { current_version: r.row.version }, "The record changed since you loaded it");
  }
}

/** 409 when the shipment is closed or cancelled (nothing changes on it any more). */
export function assertOpen(r: ShipmentRecord): void {
  if (r.row.status === "closed" || r.row.status === "cancelled") {
    throw mockError(409, "This shipment is closed or cancelled and can't be changed.", { code: "illegal_transition" }, "Shipment closed");
  }
}

export interface MutateOptions {
  ifMatch?: string | number | null;
  /** Domain event type (`shipment.line_added`) for history, the feed and the live update. */
  event: string;
  label?: string;
  payload?: Record<string, unknown>;
  /** Writes to a closed shipment are refused unless this is set (e.g. adding a note). */
  allowClosed?: boolean;
  permission?: Permission;
}

/**
 * Change a shipment the way the coordinator does: permission, version check, the change, re-derivation,
 * version + updated_at, the activity line and a live event. Returns what `fn` returns; when `fn` returns a
 * function, that is called after re-derivation (to answer with the record as the server would, e.g. its phase).
 */
export function mutateShipment<T>(id: string, opts: MutateOptions, fn: (r: ShipmentRecord) => T | (() => T)): T {
  const r = recordOf(id);
  requirePermission(opts.permission ?? "trade:write");
  checkVersion(r, opts.ifMatch);
  if (!opts.allowClosed) assertOpen(r);
  const out = fn(r);
  const at = new Date().toISOString();
  r.row.version += 1;
  r.row.updated_at = at;
  r.activity.unshift({ at, kind: "event", type: opts.event, label: opts.label ?? EVENT_LABELS[opts.event] ?? opts.event, actor_type: "human", payload: opts.payload ?? {} });
  const moves = recompute(r, { at });
  emitMockStreamEvent({ type: opts.event, subject_type: "shipment", subject_id: id, payload: { ...(opts.payload ?? {}), version: r.row.version } });
  if (moves.length) emitMockStreamEvent({ type: "shipment.tracks_updated", subject_type: "shipment", subject_id: id, payload: { moves: moves.map((m) => ({ track: m.track, to: m.to_state })) } });
  return typeof out === "function" ? (out as () => T)() : out;
}

export const EVENT_LABELS: Record<string, string> = {
  "shipment.created": "Shipment created",
  "shipment.updated": "Shipment details updated",
  "shipment.track_changed": "Status changed",
  "shipment.status_changed": "Shipment status changed",
  "shipment.tracks_updated": "Status updated from recorded facts",
  "shipment.line_added": "Cargo line added",
  "shipment.line_updated": "Cargo line updated",
  "shipment.line_removed": "Cargo line removed",
  "shipment.milestone_recorded": "Milestone recorded",
  "shipment.milestone_updated": "Milestone changed",
  "shipment.milestone_removed": "Milestone removed",
  "shipment.requirements_changed": "Required documents updated",
  "shipment.requirement_waived": "Required document waived",
  "shipment.requirement_unwaived": "Waiver withdrawn",
  "shipment.exception_planned": "Recovery options prepared",
  "shipment.exception_chosen": "Recovery option chosen",
  "shipment.tracking_subscribed": "Tracking started",
  "shipment.tracking_unsubscribed": "Tracking stopped",
  "shipment.split": "Shipment split",
  "shipment.merged": "Shipments merged",
  "shipment.duplicated": "Shipment duplicated",
  "shipment.trip_added": "Inland trip added",
  "shipment.trip_updated": "Inland trip updated",
  "shipment.share_link_created": "Share link created",
  "shipment.share_link_revoked": "Share link revoked",
};

/* ---------------- detail ---------------- */

export function detailOf(r: ShipmentRecord): ShipmentDetail {
  const rel = shipmentsDb().related;
  const open = rel.tasks.filter((t) => t.subject_id === r.row.id && !t.archived_at && t.status !== "done" && t.status !== "cancelled");
  const current = r.bookings.find((b) => b.is_current) ?? null;
  return {
    ...r.row,
    customer_name: customerName(r.row.customer_id),
    phase_label: PHASE_LABEL[r.row.phase],
    lines: r.lines,
    bookings: r.bookings,
    current_booking: current,
    containers: r.containers,
    cutoffs: cutoffsOf(r),
    milestones: r.milestones,
    open_tasks: open.map((t) => ({ id: t.id, title: t.title, detail: t.detail, due_at: t.due_at, status: t.status, source: t.source, assignee_type: t.assignee_type, assignee_user_id: t.assignee_user_id, completed_at: t.completed_at, created_at: t.created_at, shipment_id: r.row.id, subject_id: t.subject_id, subject_type: t.subject_type })),
    transitions: transitionsOf(r),
  };
}

const PHASE_LABEL: Record<Shipment["phase"], string> = {
  planning: "Planning",
  pre_shipment: "Pre-shipment",
  in_transit: "In transit",
  post_shipment: "Post-shipment",
  ready_to_close: "Ready to close",
  on_hold: "On hold",
  closed: "Closed",
  cancelled: "Cancelled",
};

export function phaseLabel(p: Shipment["phase"]): string {
  return PHASE_LABEL[p];
}


export function customerName(id: string): string | null {
  return CUSTOMER_NAMES[id] ?? null;
}

export function portName(code: string | null): string | null {
  return code ? (PORTS[code]?.name ?? null) : null;
}
