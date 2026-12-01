import type { Schema } from "@/lib/api/core/typed";

export type Booking = Schema<"BookingRead">;
export type BookingStatus = Schema<"BookingStatus">;
export type BookingRollover = Schema<"BookingRolloverRead">;
export type BookingCreate = Schema<"BookingCreate">;
export type BookingUpdate = Schema<"BookingUpdate">;
export type BookingConfirm = Schema<"BookingConfirm">;
export type BookingCancel = Schema<"BookingCancel">;
export type BookingRolloverRequest = Schema<"BookingRolloverRequest">;
export type CutoffWrite = Schema<"CutoffWrite">;
export type CutoffKind = Schema<"CutoffKind">;
export type CutoffRead = Schema<"CutoffRead">;
