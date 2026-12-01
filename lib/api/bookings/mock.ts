/**
 * Mock adapter for bookings: the backend coordinator's rules on in-memory state (current booking, DCSA
 * statuses, dead bookings, ETA ≥ ETD, carrier or forwarder, cut-offs, roll-overs with shifted cut-offs and
 * history, already-sailed guard). Also registered behind the typed operations so `callOp` works in mock mode.
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { mockDelay as delay, versioned, type Versioned, type WriteOpts } from "@/lib/api/shipment-ops/adapter";
import { actorId, badRequest, conflict, invalid, notFound, requirePermission, unprocessable } from "@/lib/api/shipment-ops/errors";
import { listShipmentContexts, partyById, shipmentVersion, type OpsShipment } from "@/lib/api/shipment-ops/context";
import { newId } from "@/lib/api/shipment-ops/ids";
import { applied, opsOf, precondition } from "@/lib/api/shipment-ops/state";
import { CUTOFF_KINDS, DEAD_STATUSES, ROLL_BLOCKED_STATUSES, cutoffColumn, hasSailed, rolloverPreview } from "./logic";
import type { BookingsApi } from "./api";
import type { Booking, BookingCreate, BookingUpdate, CutoffKind } from "./types";

function find(shipmentId: string, bookingId: string): Booking {
  const b = opsOf(shipmentId).bookings.find((x) => x.id === bookingId);
  if (!b) throw notFound("Booking");
  return b;
}

/** Known parties only (backend `_check_parties`). */
function checkParties(s: OpsShipment, ...ids: (string | null | undefined)[]) {
  const known = new Set(listShipmentContexts().flatMap((x) => [x.shipper, x.consignee, x.notify, x.forwarder, x.carrier].filter(Boolean).map((p) => p!.id)));
  for (const id of ids) if (id && !known.has(id) && !partyById(s, id)) throw badRequest("Choose a party from master data.", "party_id");
}

function schemaChecks(v: Partial<BookingCreate>) {
  const issues: { field: string; msg: string }[] = [];
  if (v.vessel_imo && !/^[0-9]{7}$/.test(v.vessel_imo)) issues.push({ field: "vessel_imo", msg: "String should match pattern '^[0-9]{7}$'" });
  for (const k of ["free_days_origin", "free_days_destination"] as const) {
    const n = v[k];
    if (n !== null && n !== undefined && (n < 0 || n > 365)) issues.push({ field: k, msg: "Input should be between 0 and 365" });
  }
  for (const [k, max] of [["booking_number", 64], ["booking_request_ref", 64], ["vessel_name", 120], ["voyage_no", 32], ["service_code", 32], ["empty_pickup_depot", 200]] as const) {
    const s = v[k];
    if (typeof s === "string" && s.length > max) issues.push({ field: k, msg: `String should have at most ${max} characters` });
  }
  if (issues.length) throw invalid(issues);
}

function checkDates(b: Pick<Booking, "etd" | "eta">, v: Partial<Pick<Booking, "etd" | "eta">>) {
  const etd = v.etd !== undefined ? v.etd : b.etd;
  const eta = v.eta !== undefined ? v.eta : b.eta;
  if (etd && eta && new Date(eta) < new Date(etd)) throw badRequest("ETA can't be before ETD.", "eta");
}

function clearCurrent(shipmentId: string) {
  for (const b of opsOf(shipmentId).bookings) b.is_current = false;
}

function definedOnly<T extends object>(v: T): Partial<T> {
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) as Partial<T>;
}

function result(shipmentId: string, b: Booking, event: string | null, payload: Record<string, unknown> = {}): Versioned<Booking> {
  const version = event ? applied(shipmentId, event, payload, b.id) : shipmentVersion(shipmentId);
  return versioned(b, version);
}


export const mockBookingsApi: BookingsApi = {
  async list(shipmentId) {
    await delay();
    requirePermission("trade:read");
    const rows = opsOf(shipmentId).bookings;
    return structuredClone([...rows].sort((a, b) => Number(b.is_current) - Number(a.is_current) || b.created_at.localeCompare(a.created_at)));
  },

  async create(shipmentId, body, opts?: WriteOpts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    schemaChecks(body);
    checkParties(s, body.carrier_id, body.forwarder_id);
    checkDates({ etd: null, eta: null }, body);
    clearCurrent(s.id);
    const now = new Date().toISOString();
    const status = body.status ?? "requested";
    const b: Booking = {
      id: newId("booking"),
      shipment_id: s.id,
      status,
      is_current: true,
      booking_number: body.booking_number ?? null,
      booking_request_ref: body.booking_request_ref ?? null,
      carrier_id: body.carrier_id ?? null,
      forwarder_id: body.forwarder_id ?? null,
      vessel_name: body.vessel_name ?? null,
      vessel_imo: body.vessel_imo ?? null,
      voyage_no: body.voyage_no ?? null,
      service_code: body.service_code ?? null,
      service_contract_ref: body.service_contract_ref ?? null,
      etd: body.etd ?? null,
      eta: body.eta ?? null,
      si_cutoff: body.si_cutoff ?? null,
      vgm_cutoff: body.vgm_cutoff ?? null,
      dg_cutoff: body.dg_cutoff ?? null,
      cy_cutoff: body.cy_cutoff ?? null,
      doc_cutoff: body.doc_cutoff ?? null,
      empty_pickup_depot: body.empty_pickup_depot ?? null,
      free_days_origin: body.free_days_origin ?? null,
      free_days_destination: body.free_days_destination ?? null,
      confirmed_at: status === "confirmed" ? now : null,
      cancelled_at: null,
      cancel_reason: null,
      created_at: now,
      rollovers: [],
    };
    opsOf(s.id).bookings.unshift(b);
    return result(s.id, b, "shipment.booking_recorded", { booking_id: b.id, status: b.status, booking_number: b.booking_number });
  },

  async update(shipmentId, bookingId, body: BookingUpdate, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    schemaChecks(body as Partial<BookingCreate>);
    const b = find(s.id, bookingId);
    const values = definedOnly(body);
    checkParties(s, values.carrier_id, values.forwarder_id);
    checkDates(b, values);
    const next = { ...b, ...values } as Booking;
    if (!next.carrier_id && !next.forwarder_id) throw badRequest("Choose the carrier or the forwarder.");
    const changed = Object.keys(values).filter((k) => (b as Record<string, unknown>)[k] !== (values as Record<string, unknown>)[k]);
    if (!changed.length) return versioned(b, shipmentVersion(s.id));
    Object.assign(b, values);
    if (DEAD_STATUSES.has(b.status)) b.is_current = false;
    if (b.status === "cancelled" && !b.cancelled_at) b.cancelled_at = new Date().toISOString();
    return result(s.id, b, "shipment.booking_updated", { booking_id: b.id, fields: changed.sort() });
  },

  async confirm(shipmentId, bookingId, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    if (!body.booking_number?.trim()) throw invalid([{ field: "booking_number", msg: "String should have at least 1 character" }]);
    schemaChecks(body);
    const b = find(s.id, bookingId);
    if (DEAD_STATUSES.has(b.status)) throw conflict("booking_cancelled", "This booking was cancelled or rejected. Record a new booking instead.");
    const values = definedOnly(body);
    checkParties(s, values.carrier_id, values.forwarder_id);
    checkDates(b, values);
    Object.assign(b, values, { status: "confirmed", confirmed_at: new Date().toISOString() });
    if (!b.is_current) {
      clearCurrent(s.id);
      b.is_current = true;
    }
    return result(s.id, b, "shipment.booking_confirmed", { booking_id: b.id, booking_number: b.booking_number, vessel_name: b.vessel_name });
  },

  async cancel(shipmentId, bookingId, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    if (!body.reason?.trim()) throw invalid([{ field: "reason", msg: "String should have at least 1 character" }]);
    if (body.reason.length > 500) throw invalid([{ field: "reason", msg: "String should have at most 500 characters" }]);
    const b = find(s.id, bookingId);
    if (b.status === "cancelled") throw conflict("booking_cancelled", "This booking is already cancelled.");
    const wasCurrent = b.is_current;
    Object.assign(b, { status: "cancelled", cancel_reason: body.reason, cancelled_at: new Date().toISOString(), is_current: false });
    return result(s.id, b, "shipment.booking_cancelled", { booking_id: b.id, booking_number: b.booking_number, reason: body.reason, was_current: wasCurrent });
  },

  async setCutoff(shipmentId, bookingId, kind: CutoffKind, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    if (!CUTOFF_KINDS.includes(kind)) throw invalid([{ field: "kind", msg: "Input should be 'si', 'vgm', 'dg', 'cy' or 'doc'" }]);
    const b = find(s.id, bookingId);
    const col = cutoffColumn(kind);
    const before = b[col];
    const same = (before ?? null) === (body.at ?? null) || (before && body.at && new Date(before).getTime() === new Date(body.at).getTime());
    if (same) return versioned(b, shipmentVersion(s.id));
    b[col] = body.at ?? null;
    return result(s.id, b, "shipment.cutoff_changed", { booking_id: b.id, cutoff: kind, from: before, to: body.at });
  },

  async rollOver(shipmentId, bookingId, body, opts) {
    await delay();
    requirePermission("trade:write");
    const s = precondition(shipmentId, opts?.ifMatch);
    const issues: { field: string; msg: string }[] = [];
    if (!body.reason?.trim()) issues.push({ field: "reason", msg: "String should have at least 1 character" });
    if (!body.vessel_name?.trim()) issues.push({ field: "vessel_name", msg: "String should have at least 1 character" });
    if (!body.voyage_no?.trim()) issues.push({ field: "voyage_no", msg: "String should have at least 1 character" });
    if (!body.etd) issues.push({ field: "etd", msg: "Field required" });
    if (issues.length) throw invalid(issues);
    schemaChecks(body);
    const b = find(s.id, bookingId);
    if (!b.is_current) throw conflict("booking_not_current", "Only the current booking can be rolled over.");
    if (ROLL_BLOCKED_STATUSES.has(b.status)) throw conflict("booking_dead", "A cancelled, rejected or completed booking can't be rolled over.", { status: b.status });
    if (hasSailed(s.ops_state)) throw conflict("already_sailed", "The cargo has sailed; it can't be rolled over any more.");
    const p = rolloverPreview(b, body);
    if (p.unchanged) throw unprocessable("rollover_unchanged", "That's the sailing the booking is already on.");
    b.rollovers = [
      ...(b.rollovers ?? []),
      {
        id: newId("rollover"),
        booking_id: b.id,
        from_vessel_name: b.vessel_name,
        from_voyage_no: b.voyage_no,
        from_etd: b.etd,
        from_eta: b.eta,
        to_vessel_name: body.vessel_name,
        to_voyage_no: body.voyage_no,
        to_etd: body.etd,
        to_eta: p.eta,
        cutoffs_before: p.before,
        cutoffs_after: p.after,
        reason: body.reason,
        rolled_at: new Date().toISOString(),
        created_by: actorId(),
      },
    ];
    for (const kind of CUTOFF_KINDS) b[cutoffColumn(kind)] = p.after[kind] ?? null;
    if (b.vessel_name !== body.vessel_name || body.vessel_imo) b.vessel_imo = body.vessel_imo ?? null;
    Object.assign(b, { vessel_name: body.vessel_name, voyage_no: body.voyage_no, etd: body.etd });
    if (p.eta) b.eta = p.eta;
    return result(s.id, b, "shipment.booking_rolled_over", { booking_id: b.id, booking_number: b.booking_number, vessel_name: body.vessel_name, voyage_no: body.voyage_no, etd: body.etd, eta: p.eta, reason: body.reason, cutoffs: p.after });
  },
};

let registered = false;

/** Serve the typed operations from this adapter in mock mode (`callOp("list_bookings", …)`). */
export function registerBookingMocks(): void {
  if (registered) return;
  registered = true;
  const m = mockBookingsApi;
  defineMockOp("list_bookings", ({ path }) => m.list(path!.shipment_id));
  defineMockOp("add_booking", async ({ path, body, ifMatch }) => (await m.create(path!.shipment_id, body!, { ifMatch })).data);
  defineMockOp("update_booking", async ({ path, body, ifMatch }) => (await m.update(path!.shipment_id, path!.booking_id, body!, { ifMatch })).data);
  defineMockOp("confirm_booking", async ({ path, body, ifMatch }) => (await m.confirm(path!.shipment_id, path!.booking_id, body!, { ifMatch })).data);
  defineMockOp("cancel_booking", async ({ path, body, ifMatch }) => (await m.cancel(path!.shipment_id, path!.booking_id, body!, { ifMatch })).data);
  defineMockOp("set_cutoff", async ({ path, body, ifMatch }) => (await m.setCutoff(path!.shipment_id, path!.booking_id, path!.kind, body!, { ifMatch })).data);
  defineMockOp("rollover_booking", async ({ path, body, ifMatch }) => (await m.rollOver(path!.shipment_id, path!.booking_id, body!, { ifMatch })).data);
}
