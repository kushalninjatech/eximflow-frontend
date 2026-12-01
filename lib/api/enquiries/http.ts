/** Enquiries over the typed operations (real paths and schema types from openapi.json). */
import { callOp } from "@/lib/api/core/ops";
import { etagFor } from "@/lib/api/core/etag";
import type { RequirementBoard, RequirementPage } from "@/lib/api/sales/types";
import type { EnquiriesApi } from "./api";

export const enquiriesHttp: EnquiriesApi = {
  list: async (query) => (await callOp("list_requirements", { query })) as RequirementPage,
  board: async (query) => (await callOp("list_requirements", { query })) as RequirementBoard,
  get: (id) => callOp("get_requirement", { path: { requirement_id: id } }),
  create: (body, opts) => callOp("create_requirement", { body, idempotencyKey: opts?.idempotencyKey }),
  update: (id, body, version) => callOp("update_requirement", { path: { requirement_id: id }, body, ifMatch: etagFor(version) }),
  archive: async (id, version) => {
    await callOp("delete_requirement", { path: { requirement_id: id }, ifMatch: etagFor(version) });
  },
  restore: (id) => callOp("restore_requirement", { path: { requirement_id: id } }),
  transition: (id, body, version) =>
    callOp("transition_requirement", { path: { requirement_id: id }, body, ifMatch: version === undefined ? undefined : etagFor(version) }),
  analysis: (id) => callOp("requirement_analysis", { path: { requirement_id: id } }),
  analyse: (id) => callOp("analyse_requirement", { path: { requirement_id: id } }),
  draftQuotation: (id, body, opts) => callOp("draft_quotation", { path: { requirement_id: id }, body: body ?? null, idempotencyKey: opts?.idempotencyKey }),
  followUps: (id, query) => callOp("list_interactions", { query: { subject_type: "requirement", subject_id: id, cursor: query?.cursor, limit: query?.limit } }),
  logFollowUp: (body, opts) => callOp("log_interaction", { body, idempotencyKey: opts?.idempotencyKey }),
};
