/**
 * The claims http adapter. `/claims` is in API_PLAN §15 but not in openapi.json yet: every call uses `request()`
 * on the planned path with hand-written types. Evidence, settlement approval and recoveries are sub-resources the
 * record page needs that the plan row doesn't spell out (marked "inferred").
 */
import type { Query } from "@/lib/api/core/config";
import { request } from "@/lib/api/core/http";
import type { ClaimsApi } from "./api";
import type { ClaimBoard } from "./types";

const enc = encodeURIComponent;

export const httpClaimsApi: ClaimsApi = {
  // MOCK: GET /claims not in openapi.json
  list: (filters, opts = {}) => request(`/claims`, { query: { ...(filters as Query), cursor: opts.cursor ?? undefined, limit: opts.limit }, signal: opts.signal }),
  // MOCK: GET /claims?group_by= not in openapi.json
  board: async (groupBy, filters, opts = {}) => (await request(`/claims`, { query: { ...(filters as Query), group_by: groupBy }, signal: opts.signal })) as ClaimBoard,
  // MOCK: GET /claims/{claim_id} not in openapi.json
  get: (id, opts = {}) => request(`/claims/${enc(id)}`, { signal: opts.signal }),
  // MOCK: POST /claims not in openapi.json
  create: (body, opts = {}) => request(`/claims`, { method: "POST", body, idempotencyKey: opts.idempotencyKey }),
  // MOCK: PATCH /claims/{claim_id} not in openapi.json
  update: (id, body, opts) => request(`/claims/${enc(id)}`, { method: "PATCH", body, ifMatch: opts.ifMatch }),
  // MOCK: DELETE /claims/{claim_id} not in openapi.json
  archive: async (id, opts) => {
    await request(`/claims/${enc(id)}`, { method: "DELETE", ifMatch: opts.ifMatch });
  },
  // MOCK: POST /claims/{claim_id}/transitions not in openapi.json
  transition: (id, body, opts) => request(`/claims/${enc(id)}/transitions`, { method: "POST", body, ifMatch: opts.ifMatch, idempotencyKey: opts.idempotencyKey }),
  // MOCK: PUT /claims/{claim_id}/settlement not in openapi.json
  settle: (id, body, opts) => request(`/claims/${enc(id)}/settlement`, { method: "PUT", body, ifMatch: opts.ifMatch }),
  // MOCK: POST /claims/{claim_id}/settlement/decide not in openapi.json (inferred)
  decideSettlement: (id, body, opts) => request(`/claims/${enc(id)}/settlement/decide`, { method: "POST", body, ifMatch: opts.ifMatch, idempotencyKey: opts.idempotencyKey }),
  // MOCK: POST /claims/{claim_id}/recoveries not in openapi.json (inferred)
  addRecovery: (id, body, opts = {}) => request(`/claims/${enc(id)}/recoveries`, { method: "POST", body, idempotencyKey: opts.idempotencyKey }),
  // MOCK: POST /claims/{claim_id}/evidence not in openapi.json (inferred)
  addEvidence: (id, body, opts = {}) => {
    const form = new FormData();
    form.set("kind", body.kind);
    if (body.note) form.set("note", body.note);
    if (typeof File !== "undefined" && body.file instanceof File) form.set("file", body.file);
    return request(`/claims/${enc(id)}/evidence`, { method: "POST", form, idempotencyKey: opts.idempotencyKey });
  },
  // MOCK: DELETE /claims/{claim_id}/evidence/{evidence_id} not in openapi.json (inferred)
  removeEvidence: async (id, evidenceId) => {
    await request(`/claims/${enc(id)}/evidence/${enc(evidenceId)}`, { method: "DELETE" });
    return request(`/claims/${enc(id)}`);
  },
};
