/**
 * Bookings, cut-offs and roll-overs (Group H: SHP-03d, SHP-06, SHP-07, SHP-08).
 *
 *   import { useBookings, useConfirmBooking, cutoffsOf, bookingGuards } from "@/lib/api/bookings";
 */
export type * from "./types";
export type { BookingsApi } from "./api";
export { httpBookingsApi } from "./api";
export { mockBookingsApi, registerBookingMocks } from "./mock";
export { bookingsApi } from "./adapter";
export * from "./logic";
export * from "./hooks";
