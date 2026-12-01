/**
 * Booking, cut-off and roll-over rules (SHP-03d, SHP-06/07/08), ported from the backend's coordinator and
 * execution handlers so the dialogs explain a refusal before the API has to. Pure, no I/O.
 */
import type { Booking, BookingConfirm, BookingCreateInput as BookingCreate, BookingRolloverInput as BookingRolloverRequest, BookingStatus, BookingUpdate, CutoffKind } from "./types";

type OpsState = "planning" | "booked" | "cargo_ready" | "gated_in" | "sailed" | "arrived" | "delivered";

/** Cut-off kinds in the order a shipment usually meets them. */
export const CUTOFF_KINDS: readonly CutoffKind[] = ["doc", "si", "dg", "vgm", "cy"];

export type CutoffColumn = "si_cutoff" | "vgm_cutoff" | "dg_cutoff" | "cy_cutoff" | "doc_cutoff";

export function cutoffColumn(kind: CutoffKind): CutoffColumn {
  return `${kind}_cutoff` as CutoffColumn;
}

/** A cancelled or rejected booking can't be confirmed again (backend DEAD_BOOKING_STATUSES). */
export const DEAD_STATUSES: ReadonlySet<BookingStatus> = new Set(["cancelled", "rejected"]);
/** A roll-over needs a live booking (backend ROLL_BLOCKED_STATUSES). */
export const ROLL_BLOCKED_STATUSES: ReadonlySet<BookingStatus> = new Set(["cancelled", "rejected", "completed"]);

const OPS_ORDER: readonly OpsState[] = ["planning", "booked", "cargo_ready", "gated_in", "sailed", "arrived", "delivered"];

export function hasSailed(opsState: string | null | undefined): boolean {
  const i = OPS_ORDER.indexOf((opsState ?? "planning") as OpsState);
  return i >= OPS_ORDER.indexOf("sailed");
}

export type Tone = "neutral" | "info" | "ok" | "warn" | "block";

export function bookingStatusTone(status: BookingStatus): Tone {
  switch (status) {
    case "confirmed":
    case "completed":
      return "ok";
    case "requested":
    case "received":
      return "info";
    case "pending_amendment":
      return "warn";
    case "rejected":
    case "cancelled":
      return "block";
  }
}

/** The current booking (one at most), else the newest live one. */
export function currentBooking(bookings: readonly Booking[]): Booking | null {
  return bookings.find((b) => b.is_current) ?? null;
}

/** Earlier bookings, newest first (cancelled ones and those a new booking replaced). */
export function bookingHistory(bookings: readonly Booking[]): Booking[] {
  return bookings.filter((b) => !b.is_current).sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export interface BookingGuards {
  canConfirm: boolean;
  canCancel: boolean;
  canRollOver: boolean;
  /** Why a roll-over isn't possible, as the API's code. */
  rollOverBlocked: "booking_not_current" | "booking_dead" | "already_sailed" | null;
  canEditCutoffs: boolean;
  /** Status changes `PATCH` accepts from here (confirm has its own action). */
  statuses: NonNullable<BookingUpdate["status"]>[];
}

export function bookingGuards(b: Booking, opsState: string | null | undefined): BookingGuards {
  const dead = DEAD_STATUSES.has(b.status);
  const rollOverBlocked = !b.is_current ? "booking_not_current" : ROLL_BLOCKED_STATUSES.has(b.status) ? "booking_dead" : hasSailed(opsState) ? "already_sailed" : null;
  return {
    canConfirm: !dead && b.status !== "confirmed" && b.status !== "completed",
    canCancel: b.status !== "cancelled",
    canRollOver: rollOverBlocked === null,
    rollOverBlocked,
    canEditCutoffs: !dead,
    statuses: nextStatuses(b.status),
  };
}

/** The status moves a person can make with PATCH (BookingUpdate.status), per DCSA Booking 2.0. */
export function nextStatuses(status: BookingStatus): NonNullable<BookingUpdate["status"]>[] {
  switch (status) {
    case "requested":
      return ["received", "rejected", "cancelled"];
    case "received":
      return ["pending_amendment", "rejected", "cancelled"];
    case "confirmed":
      return ["pending_amendment", "completed", "cancelled"];
    case "pending_amendment":
      return ["received", "rejected", "cancelled"];
    case "completed":
    case "rejected":
    case "cancelled":
      return [];
  }
}

/* ------------------------------------------------------------------ cut-offs */

export interface CutoffFacts {
  siSent?: boolean;
  vgmSubmitted?: boolean;
  dgFinal?: boolean;
  gatedIn?: boolean;
  docsDone?: boolean;
}

export interface CutoffView {
  kind: CutoffKind;
  at: string | null;
  done: boolean;
  /** Past and not done. */
  missed: boolean;
  /** neutral > 48 h, warn ≤ 48 h, block ≤ 6 h or missed; ok when done. */
  tone: "neutral" | "warn" | "block" | "ok";
  /** Milliseconds left (negative once past); null when not set. */
  leftMs: number | null;
}

const HOUR = 3_600_000;

export function cutoffDone(kind: CutoffKind, facts: CutoffFacts): boolean {
  switch (kind) {
    case "si":
      return !!facts.siSent;
    case "vgm":
      return !!facts.vgmSubmitted;
    case "dg":
      return !!facts.dgFinal;
    case "cy":
      return !!facts.gatedIn;
    case "doc":
      return !!facts.docsDone;
  }
}

/** Every cut-off of a booking with its state, set ones by time then unset ones. */
export function cutoffsOf(b: Pick<Booking, CutoffColumn>, facts: CutoffFacts = {}, now = Date.now()): CutoffView[] {
  const views = CUTOFF_KINDS.map((kind): CutoffView => {
    const at = b[cutoffColumn(kind)] ?? null;
    const done = cutoffDone(kind, facts);
    const leftMs = at ? new Date(at).getTime() - now : null;
    const missed = !done && leftMs !== null && leftMs < 0;
    const tone = done ? "ok" : leftMs === null ? "neutral" : leftMs <= 6 * HOUR ? "block" : leftMs <= 48 * HOUR ? "warn" : "neutral";
    return { kind, at, done, missed, tone, leftMs };
  });
  return views.sort((a, b) => (a.at && b.at ? a.at.localeCompare(b.at) : a.at ? -1 : b.at ? 1 : 0));
}

/** The next cut-off that still needs work: a missed one first, else the soonest open one. */
export function nextCutoff(views: readonly CutoffView[]): CutoffView | null {
  return views.find((v) => v.missed) ?? views.find((v) => !v.done && v.at !== null) ?? null;
}

/** Cut-offs must fall before the sailing; returns the kinds that don't. */
export function cutoffsAfterEtd(b: Pick<Booking, CutoffColumn | "etd">): CutoffKind[] {
  if (!b.etd) return [];
  const etd = new Date(b.etd).getTime();
  return CUTOFF_KINDS.filter((k) => {
    const at = b[cutoffColumn(k)];
    return !!at && new Date(at).getTime() > etd;
  });
}

/* ------------------------------------------------------------------ roll-over */

export interface RolloverPreview {
  /** ETD shift in milliseconds (null when the booking had no ETD). */
  deltaMs: number | null;
  before: Partial<Record<CutoffKind, string>>;
  after: Partial<Record<CutoffKind, string>>;
  eta: string | null;
  unchanged: boolean;
}

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

/**
 * What a roll-over does to the booking (backend `_roll_over`): cut-offs not given move with the ETD when
 * `shift_cutoffs` (the default), the ETA moves with it unless given, and the old values are kept as history.
 */
export function rolloverPreview(b: Booking, r: BookingRolloverRequest): RolloverPreview {
  const newEtd = new Date(r.etd).getTime();
  const deltaMs = b.etd ? newEtd - new Date(b.etd).getTime() : null;
  const shift = r.shift_cutoffs ?? true;
  const before: Partial<Record<CutoffKind, string>> = {};
  const after: Partial<Record<CutoffKind, string>> = {};
  for (const kind of CUTOFF_KINDS) {
    const col = cutoffColumn(kind);
    const old = b[col];
    const given = (r as Partial<Record<CutoffColumn, string | null>>)[col];
    let next: string | null = given !== undefined && given !== null ? given : old;
    if ((given === undefined || given === null) && shift && old && deltaMs !== null) next = iso(new Date(old).getTime() + deltaMs);
    if (old) before[kind] = old;
    if (next) after[kind] = next;
  }
  let eta = r.eta ?? null;
  if (!eta && b.eta && deltaMs !== null) eta = iso(new Date(b.eta).getTime() + deltaMs);
  const unchanged = r.vessel_name === b.vessel_name && r.voyage_no === b.voyage_no && b.etd !== null && newEtd === new Date(b.etd).getTime();
  return { deltaMs, before, after, eta: eta ?? b.eta, unchanged };
}

export type RolloverIssue = "booking_not_current" | "booking_dead" | "already_sailed" | "rollover_unchanged" | "reason_required" | "vessel_required" | "voyage_required" | "etd_required" | "imo_format" | "eta_before_etd";

export function validateRollover(b: Booking, r: Partial<BookingRolloverRequest>, opsState: string | null | undefined): RolloverIssue[] {
  const out: RolloverIssue[] = [];
  const guard = bookingGuards(b, opsState).rollOverBlocked;
  if (guard) out.push(guard);
  if (!r.reason?.trim()) out.push("reason_required");
  if (!r.vessel_name?.trim()) out.push("vessel_required");
  if (!r.voyage_no?.trim()) out.push("voyage_required");
  if (!r.etd) out.push("etd_required");
  if (r.vessel_imo && !/^\d{7}$/.test(r.vessel_imo)) out.push("imo_format");
  if (r.etd && r.eta && new Date(r.eta) < new Date(r.etd)) out.push("eta_before_etd");
  if (!out.length && r.etd && r.vessel_name && r.voyage_no && rolloverPreview(b, r as BookingRolloverRequest).unchanged) out.push("rollover_unchanged");
  return out;
}

/* ------------------------------------------------------------------ booking form */

/** IMO ship identification number: 7 digits, the last a check digit (Σ dᵢ·(7…2) mod 10). */
export function imoCheck(raw: string | null | undefined): { ok: boolean; code: "format" | "check_digit" | null; value: string } {
  const value = (raw ?? "").replace(/^IMO\s*/i, "").replace(/\s+/g, "");
  if (!/^\d{7}$/.test(value)) return { ok: false, code: "format", value };
  const sum = [...value.slice(0, 6)].reduce((acc, d, i) => acc + Number(d) * (7 - i), 0);
  return sum % 10 === Number(value[6]) ? { ok: true, code: null, value } : { ok: false, code: "check_digit", value };
}

/** A valid IMO number for six leading digits (fixtures, tests). */
export function withImoCheckDigit(six: string): string {
  const sum = [...six].reduce((acc, d, i) => acc + Number(d) * (7 - i), 0);
  return `${six}${sum % 10}`;
}

export type BookingField = keyof BookingCreate;
export type BookingFormErrors = Partial<Record<BookingField | "_", string>>;

/** Client checks matching the schema and the coordinator (codes; the screen maps them to copy). */
export function validateBookingForm(v: Partial<BookingCreate>, opts: { requireNumber?: boolean; requireParty?: boolean } = {}): BookingFormErrors {
  const e: BookingFormErrors = {};
  if (opts.requireNumber && !v.booking_number?.trim()) e.booking_number = "required";
  if (v.booking_number && v.booking_number.length > 64) e.booking_number = "too_long";
  if (v.vessel_imo && !/^\d{7}$/.test(v.vessel_imo)) e.vessel_imo = "imo_format";
  if (v.vessel_name && v.vessel_name.length > 120) e.vessel_name = "too_long";
  if (v.voyage_no && v.voyage_no.length > 32) e.voyage_no = "too_long";
  for (const k of ["free_days_origin", "free_days_destination"] as const) {
    const n = v[k];
    if (n !== null && n !== undefined && (!Number.isInteger(n) || n < 0 || n > 365)) e[k] = "free_days_range";
  }
  if (v.etd && v.eta && new Date(v.eta) < new Date(v.etd)) e.eta = "eta_before_etd";
  if (opts.requireParty && !v.carrier_id && !v.forwarder_id) e._ = "carrier_or_forwarder";
  return e;
}

/** The confirm dialog pre-filled from the booking. */
export function confirmDefaults(b: Booking): Partial<BookingConfirm> {
  return {
    booking_number: b.booking_number ?? "",
    carrier_id: b.carrier_id,
    forwarder_id: b.forwarder_id,
    vessel_name: b.vessel_name,
    vessel_imo: b.vessel_imo,
    voyage_no: b.voyage_no,
    service_code: b.service_code,
    etd: b.etd,
    eta: b.eta,
    si_cutoff: b.si_cutoff,
    vgm_cutoff: b.vgm_cutoff,
    dg_cutoff: b.dg_cutoff,
    cy_cutoff: b.cy_cutoff,
    doc_cutoff: b.doc_cutoff,
    empty_pickup_depot: b.empty_pickup_depot,
    free_days_origin: b.free_days_origin,
    free_days_destination: b.free_days_destination,
  };
}

/** Only the fields that changed, for PATCH (an unchanged PATCH is a no-op on the server anyway). */
export function bookingPatch(b: Booking, next: Partial<BookingUpdate>): BookingUpdate {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) {
    if (v === undefined) continue;
    if ((b as Record<string, unknown>)[k] !== v) out[k] = v;
  }
  return out as BookingUpdate;
}

/** "Northern Star · 0471W" (or the one that's known). */
export function vesselVoyage(b: Pick<Booking, "vessel_name" | "voyage_no">): string | null {
  return [b.vessel_name, b.voyage_no].filter(Boolean).join(" · ") || null;
}

/** Whole days between ETD and ETA (rounded), or null. */
export function transitDays(b: Pick<Booking, "etd" | "eta">): number | null {
  if (!b.etd || !b.eta) return null;
  return Math.round((new Date(b.eta).getTime() - new Date(b.etd).getTime()) / 86_400_000);
}
