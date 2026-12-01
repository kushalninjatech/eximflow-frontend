/**
 * Exception planner data access: per-shipment operations from the contract (`callOp`), plus the cross-shipment
 * list for the planner page, which isn't in openapi.json yet.
 */
import { request } from "@/lib/api/core/http";
import { callOp } from "@/lib/api/core/ops";
import { byMode } from "@/lib/api/ai-admin/adapter";
import { listAllExceptionsMock, registerExceptionPlannerMocks } from "./mock";
import type { ExceptionPage, ExceptionPlanRequest, RecoveryOptionKey, ShipmentException } from "./types";

registerExceptionPlannerMocks();

export interface ExceptionListQuery {
  status?: ShipmentException["status"] | null;
  cursor?: string | null;
  limit?: number;
}

export interface ExceptionPlannerApi {
  all(query?: ExceptionListQuery): Promise<ExceptionPage>;
  forShipment(shipmentId: string): Promise<ShipmentException[]>;
  get(shipmentId: string, exceptionId: string): Promise<ShipmentException>;
  plan(shipmentId: string, body: ExceptionPlanRequest, idempotencyKey?: string): Promise<ShipmentException>;
  /** Choose a recovery option. Send the version you saw (`ifMatch`); messages become approvals, never sends. */
  choose(shipmentId: string, exceptionId: string, option: RecoveryOptionKey, ifMatch?: string, idempotencyKey?: string): Promise<ShipmentException>;
}

const contract = {
  forShipment: (shipment_id: string) => callOp("list_exceptions", { path: { shipment_id } }),
  get: (shipment_id: string, exception_id: string) => callOp("get_exception", { path: { shipment_id, exception_id } }),
  plan: (shipment_id: string, body: ExceptionPlanRequest, idempotencyKey?: string) => callOp("plan_exception", { path: { shipment_id }, body, idempotencyKey }),
  choose: (shipment_id: string, exception_id: string, option: RecoveryOptionKey, ifMatch?: string, idempotencyKey?: string) =>
    callOp("choose_option", { path: { shipment_id, exception_id }, body: { option }, ifMatch, idempotencyKey }),
};

export const httpExceptionPlanner: ExceptionPlannerApi = {
  ...contract,
  // MOCK: GET /exceptions not in openapi.json (open recovery plans across shipments)
  all: (q = {}) => request<ExceptionPage>("/exceptions", { query: { status: q.status ?? undefined, cursor: q.cursor ?? undefined, limit: q.limit } }),
};

export const mockExceptionPlanner: ExceptionPlannerApi = { ...contract, all: (q) => listAllExceptionsMock(q) };

export const exceptionPlannerApi: ExceptionPlannerApi = byMode({ http: httpExceptionPlanner, mock: mockExceptionPlanner });
