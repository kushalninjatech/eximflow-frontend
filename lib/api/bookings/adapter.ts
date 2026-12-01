/**
 * The bookings adapter screens' hooks call: http or mock, chosen per call. Importing it registers the mock
 * behind the typed operations so `callOp("list_bookings", …)` works in mock mode too.
 */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { registerShipmentOpsStream } from "@/lib/api/shipment-ops/stream";
import { httpBookingsApi, type BookingsApi } from "./api";
import { mockBookingsApi, registerBookingMocks } from "./mock";

registerShipmentOpsStream();

registerBookingMocks();

export const bookingsApi: BookingsApi = byMode(httpBookingsApi, mockBookingsApi);
