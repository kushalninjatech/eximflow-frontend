/** Bank submissions over the typed operations (real paths and schema types from openapi.json). */
import { etagFor } from "@/lib/api/core/etag";
import { request } from "@/lib/api/core/http";
import { callOp } from "@/lib/api/core/ops";
import type { Page } from "@/lib/api/core/types";
import type { BankSubmissionsApi } from "./api";
import type { BankFacility } from "./types";

const path = (bank_submission_id: string) => ({ bank_submission_id });

export const bankSubmissionsHttp: BankSubmissionsApi = {
  list: (query) => callOp("list_bank_submissions", { query }),
  get: (id) => callOp("get_bank_submission", { path: path(id) }),
  create: (body, opts) => callOp("create_bank_submission", { body: { ...body, tenor_days: body.tenor_days ?? 0 }, idempotencyKey: opts?.idempotencyKey }),
  update: (id, body, version) => callOp("update_bank_submission", { path: path(id), body, ifMatch: etagFor(version) }),
  transition: (id, body, version) => callOp("transition_bank_submission", { path: path(id), body, ifMatch: etagFor(version) }),
  accept: (id, body, version) => callOp("accept_bank_submission", { path: path(id), body, ifMatch: etagFor(version) }),
  addDiscrepancy: (id, body, opts) => callOp("add_bank_discrepancy", { path: path(id), body, idempotencyKey: opts?.idempotencyKey }),
  updateDiscrepancy: (id, discrepancy_id, body, version) =>
    callOp("update_bank_discrepancy", { path: { bank_submission_id: id, discrepancy_id }, body, ifMatch: etagFor(version) }),

  // MOCK: GET /bank-facilities not in openapi.json
  facilities: (query) => request<Page<BankFacility>>("/bank-facilities", { query }),
  // MOCK: GET /bank-facilities/{id} not in openapi.json
  facility: (id) => request<BankFacility>(`/bank-facilities/${encodeURIComponent(id)}`),
  // MOCK: POST /bank-facilities not in openapi.json
  createFacility: (body, opts) => request<BankFacility>("/bank-facilities", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /bank-facilities/{id} not in openapi.json
  updateFacility: (id, body, version) => request<BankFacility>(`/bank-facilities/${encodeURIComponent(id)}`, { method: "PATCH", body, ifMatch: etagFor(version) }),
  // MOCK: DELETE /bank-facilities/{id} not in openapi.json (archives)
  archiveFacility: async (id, version) => {
    await request<void>(`/bank-facilities/${encodeURIComponent(id)}`, { method: "DELETE", ifMatch: etagFor(version) });
  },
  // MOCK: POST /bank-facilities/{id}/drawdowns not in openapi.json
  addDrawdown: (id, body, opts) => request<BankFacility>(`/bank-facilities/${encodeURIComponent(id)}/drawdowns`, { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: POST /bank-facilities/{id}/drawdowns/{drawdown_id}/repay not in openapi.json
  repayDrawdown: (id, drawdownId, body) =>
    request<BankFacility>(`/bank-facilities/${encodeURIComponent(id)}/drawdowns/${encodeURIComponent(drawdownId)}/repay`, { method: "POST", body }),
};
