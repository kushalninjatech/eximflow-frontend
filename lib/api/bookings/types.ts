import type { Schema } from "@/lib/api/core/typed";

export type Booking = Schema<"BookingRead">;
export type BookingStatus = Schema<"BookingStatus">;
export type BookingRollover = Schema<"BookingRolloverRead">;
export type BookingCreate = Schema<"BookingCreate">;
export type BookingUpdate = Schema<"BookingUpdate">;
export type BookingConfirm = Schema<"BookingConfirm">;
export type BookingCancel = Schema<"BookingCancel">;
export type BookingRolloverRequest = Schema<"BookingRolloverRequest">;
/** BookingCreate with `status` optional (defaults to "requested"). */
export type BookingCreateInput = Omit<BookingCreate, "status"> & Partial<Pick<BookingCreate, "status">>;
/** BookingRolloverRequest with `shift_cutoffs` optional (defaults to true). */
export type BookingRolloverInput = Omit<BookingRolloverRequest, "shift_cutoffs"> & Partial<Pick<BookingRolloverRequest, "shift_cutoffs">>;
export type CutoffWrite = Schema<"CutoffWrite">;
export type CutoffKind = Schema<"CutoffKind">;
export type CutoffRead = Schema<"CutoffRead">;
