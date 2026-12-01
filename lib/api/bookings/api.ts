/**
 * Bookings, cut-offs and roll-overs (SHP-03d, SHP-06/07/08). One method per backend operation (operationId in
 * the comment). Writes check the SHIPMENT's version: pass the shipment's ETag as `ifMatch`; every write returns
 * the shipment's new ETag.
 */
import { callOp } from "@/lib/api/core/ops";
import { extra, withEtag, type Versioned, type WriteOpts } from "@/lib/api/shipment-ops/adapter";
import type { Booking, BookingCancel, BookingConfirm, BookingCreateInput, BookingRolloverInput, BookingUpdate, CutoffKind, CutoffWrite } from "./types";

export interface BookingsApi {
  /** list_bookings: GET /shipments/{shipment_id}/bookings (current first, then history). */
  list(shipmentId: string, signal?: AbortSignal): Promise<Booking[]>;
  /** add_booking: POST /shipments/{shipment_id}/bookings — becomes the current booking. */
  create(shipmentId: string, body: BookingCreateInput, opts?: WriteOpts): Promise<Versioned<Booking>>;
  /** update_booking: PATCH …/bookings/{booking_id} (status moves other than confirm). */
  update(shipmentId: string, bookingId: string, body: BookingUpdate, opts?: WriteOpts): Promise<Versioned<Booking>>;
  /** confirm_booking: POST …/bookings/{booking_id}/confirm — the carrier's number, vessel, dates, cut-offs. */
  confirm(shipmentId: string, bookingId: string, body: BookingConfirm, opts?: WriteOpts): Promise<Versioned<Booking>>;
  /** cancel_booking: POST …/bookings/{booking_id}/cancel {reason}. */
  cancel(shipmentId: string, bookingId: string, body: BookingCancel, opts?: WriteOpts): Promise<Versioned<Booking>>;
  /** set_cutoff: PUT …/bookings/{booking_id}/cutoffs/{kind} {at} (null clears it). */
  setCutoff(shipmentId: string, bookingId: string, kind: CutoffKind, body: CutoffWrite, opts?: WriteOpts): Promise<Versioned<Booking>>;
  /** rollover_booking: POST …/bookings/{booking_id}/rollover — new vessel/voyage/ETD with reason, history kept. */
  rollOver(shipmentId: string, bookingId: string, body: BookingRolloverInput, opts?: WriteOpts): Promise<Versioned<Booking>>;
}

export const httpBookingsApi: BookingsApi = {
  list: (shipment_id, signal) => callOp("list_bookings", { path: { shipment_id }, signal }),
  create: (shipment_id, body, opts) => withEtag("add_booking", { path: { shipment_id }, body: { status: "requested", ...body }, ...extra(opts) }),
  update: (shipment_id, booking_id, body, opts) => withEtag("update_booking", { path: { shipment_id, booking_id }, body, ...extra(opts) }),
  confirm: (shipment_id, booking_id, body, opts) => withEtag("confirm_booking", { path: { shipment_id, booking_id }, body, ...extra(opts) }),
  cancel: (shipment_id, booking_id, body, opts) => withEtag("cancel_booking", { path: { shipment_id, booking_id }, body, ...extra(opts) }),
  setCutoff: (shipment_id, booking_id, kind, body, opts) => withEtag("set_cutoff", { path: { shipment_id, booking_id, kind }, body, ...extra(opts) }),
  rollOver: (shipment_id, booking_id, body, opts) => withEtag("rollover_booking", { path: { shipment_id, booking_id }, body: { shift_cutoffs: true, ...body }, ...extra(opts) }),
};
