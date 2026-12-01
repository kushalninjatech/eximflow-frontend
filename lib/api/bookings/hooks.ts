"use client";

/**
 * Bookings hooks (SHP-03d, SHP-06/07/08). Screens use only these. Writes take the shipment's ETag as `ifMatch`
 * (from the shipment record, or `useShipmentOpsEtag` after a write here) and apply optimistically.
 */
import { useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import type { WriteOpts } from "@/lib/api/shipment-ops/adapter";
import { patchById, useOpsMutation } from "@/lib/api/shipment-ops/hooks";
import { bookingsApi } from "./adapter";
import { cutoffColumn, rolloverPreview } from "./logic";
import type { Booking, BookingCancel, BookingConfirm, BookingCreateInput as BookingCreate, BookingRolloverInput as BookingRolloverRequest, BookingUpdate, CutoffKind } from "./types";

export const bookingsKey = (shipmentId: string) => opKey("list_bookings", { path: { shipment_id: shipmentId } });

export function useBookings(shipmentId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: bookingsKey(shipmentId),
    queryFn: ({ signal }) => bookingsApi.list(shipmentId, signal),
    enabled: options.enabled ?? !!shipmentId,
  });
}

type W<T> = T & { opts?: WriteOpts };

export function useCreateBooking(shipmentId: string) {
  return useOpsMutation<W<{ body: BookingCreate }>, Booking>({
    shipmentId,
    create: true,
    mutationFn: ({ body, opts }, { idempotencyKey }) => bookingsApi.create(shipmentId, body, { ...opts, idempotencyKey }),
  });
}

export function useUpdateBooking(shipmentId: string) {
  return useOpsMutation<W<{ bookingId: string; body: BookingUpdate }>, Booking>({
    shipmentId,
    mutationFn: ({ bookingId, body, opts }) => bookingsApi.update(shipmentId, bookingId, body, opts),
    optimistic: { key: () => bookingsKey(shipmentId), apply: (old, { bookingId, body }) => patchById<Booking>(old, bookingId, (b) => ({ ...b, ...stripUndefined(body) }) as Booking) },
  });
}

export function useConfirmBooking(shipmentId: string) {
  return useOpsMutation<W<{ bookingId: string; body: BookingConfirm }>, Booking>({
    shipmentId,
    mutationFn: ({ bookingId, body, opts }) => bookingsApi.confirm(shipmentId, bookingId, body, opts),
    optimistic: { key: () => bookingsKey(shipmentId), apply: (old, { bookingId, body }) => patchById<Booking>(old, bookingId, (b) => ({ ...b, ...stripUndefined(body), status: "confirmed", is_current: true }) as Booking) },
  });
}

export function useCancelBooking(shipmentId: string) {
  return useOpsMutation<W<{ bookingId: string; body: BookingCancel }>, Booking>({
    shipmentId,
    mutationFn: ({ bookingId, body, opts }) => bookingsApi.cancel(shipmentId, bookingId, body, opts),
    optimistic: { key: () => bookingsKey(shipmentId), apply: (old, { bookingId, body }) => patchById<Booking>(old, bookingId, (b) => ({ ...b, status: "cancelled", is_current: false, cancel_reason: body.reason })) },
  });
}

export function useSetCutoff(shipmentId: string) {
  return useOpsMutation<W<{ bookingId: string; kind: CutoffKind; at: string | null }>, Booking>({
    shipmentId,
    mutationFn: ({ bookingId, kind, at, opts }) => bookingsApi.setCutoff(shipmentId, bookingId, kind, { at }, opts),
    optimistic: { key: () => bookingsKey(shipmentId), apply: (old, { bookingId, kind, at }) => patchById<Booking>(old, bookingId, (b) => ({ ...b, [cutoffColumn(kind)]: at })) },
  });
}

export function useRollOverBooking(shipmentId: string) {
  return useOpsMutation<W<{ bookingId: string; body: BookingRolloverRequest }>, Booking>({
    shipmentId,
    mutationFn: ({ bookingId, body, opts }) => bookingsApi.rollOver(shipmentId, bookingId, body, opts),
    optimistic: {
      key: () => bookingsKey(shipmentId),
      apply: (old, { bookingId, body }) =>
        patchById<Booking>(old, bookingId, (b) => {
          const p = rolloverPreview(b, body);
          const next: Booking = { ...b, vessel_name: body.vessel_name, voyage_no: body.voyage_no, etd: body.etd, eta: p.eta };
          for (const k of ["si", "vgm", "dg", "cy", "doc"] as const) next[cutoffColumn(k)] = p.after[k] ?? null;
          return next;
        }),
    },
  });
}

function stripUndefined<T extends object>(v: T): Partial<T> {
  return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined)) as Partial<T>;
}
