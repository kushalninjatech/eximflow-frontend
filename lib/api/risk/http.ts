/**
 * The risk http adapter. No risk endpoint is in openapi.json yet, so each call uses `request()` on the path the
 * backend design names (feat/screening plan G1, API_PLAN §15) with the hand-written types; swap to the typed
 * `api.*` client after `pnpm api:types` once they ship.
 */
import { request } from "@/lib/api/core/http";
import type { Query } from "@/lib/api/core/config";
import type { RiskApi } from "./api";
import type { DeclarationFilters, PolicyFilters, ScreeningFilters } from "./types";

const enc = encodeURIComponent;
const q = (filters: object, opts: { cursor?: string | null; limit?: number } = {}): Query => ({ ...(filters as Query), cursor: opts.cursor ?? undefined, limit: opts.limit });

export const httpRiskApi: RiskApi = {
  // MOCK: GET /screening-lists not in openapi.json
  listScreeningLists: (opts = {}) => request(`/screening-lists`, { signal: opts.signal }),
  // MOCK: GET /screenings not in openapi.json
  listScreenings: (filters: ScreeningFilters, opts = {}) => request(`/screenings`, { query: q(filters, opts), signal: opts.signal }),
  // MOCK: GET /screenings/{screening_id} not in openapi.json
  getScreening: (id, opts = {}) => request(`/screenings/${enc(id)}`, { signal: opts.signal }),
  // MOCK: GET /parties/{party_id}/screenings not in openapi.json
  listPartyScreenings: (partyId, opts = {}) => request(`/parties/${enc(partyId)}/screenings`, { signal: opts.signal }),
  // MOCK: POST /parties/{party_id}/screenings not in openapi.json
  runScreening: (partyId, body, opts = {}) => request(`/parties/${enc(partyId)}/screenings`, { method: "POST", body, idempotencyKey: opts.idempotencyKey }),
  // MOCK: POST /screening-matches/{match_id}/decide not in openapi.json
  decideMatch: (matchId, body, opts) => request(`/screening-matches/${enc(matchId)}/decide`, { method: "POST", body, ifMatch: opts.ifMatch, idempotencyKey: opts.idempotencyKey }),

  // MOCK: GET /insurance-policies not in openapi.json
  listPolicies: (filters: PolicyFilters, opts = {}) => request(`/insurance-policies`, { query: q(filters, opts), signal: opts.signal }),
  // MOCK: GET /insurance-policies/{policy_id} not in openapi.json
  getPolicy: (id, opts = {}) => request(`/insurance-policies/${enc(id)}`, { signal: opts.signal }),
  // MOCK: POST /insurance-policies not in openapi.json
  createPolicy: (body, opts = {}) => request(`/insurance-policies`, { method: "POST", body, idempotencyKey: opts.idempotencyKey }),
  // MOCK: PATCH /insurance-policies/{policy_id} not in openapi.json
  updatePolicy: (id, body, opts) => request(`/insurance-policies/${enc(id)}`, { method: "PATCH", body, ifMatch: opts.ifMatch }),
  // MOCK: DELETE /insurance-policies/{policy_id} not in openapi.json
  archivePolicy: async (id, opts) => {
    await request(`/insurance-policies/${enc(id)}`, { method: "DELETE", ifMatch: opts.ifMatch });
  },

  // MOCK: GET /insurance-declarations not in openapi.json
  listDeclarations: (filters: DeclarationFilters, opts = {}) => request(`/insurance-declarations`, { query: q(filters, opts), signal: opts.signal }),
  // MOCK: GET /insurance-declarations/{declaration_id} not in openapi.json
  getDeclaration: (id, opts = {}) => request(`/insurance-declarations/${enc(id)}`, { signal: opts.signal }),
  // MOCK: POST /insurance-declarations not in openapi.json
  createDeclaration: (body, opts = {}) => request(`/insurance-declarations`, { method: "POST", body, idempotencyKey: opts.idempotencyKey }),
  // MOCK: PATCH /insurance-declarations/{declaration_id} not in openapi.json
  updateDeclaration: (id, body, opts) => request(`/insurance-declarations/${enc(id)}`, { method: "PATCH", body, ifMatch: opts.ifMatch }),
  // MOCK: DELETE /insurance-declarations/{declaration_id} not in openapi.json
  archiveDeclaration: async (id, opts) => {
    await request(`/insurance-declarations/${enc(id)}`, { method: "DELETE", ifMatch: opts.ifMatch });
  },
  // MOCK: POST /insurance-declarations/{declaration_id}/transitions not in openapi.json
  transitionDeclaration: (id, body, opts) => request(`/insurance-declarations/${enc(id)}/transitions`, { method: "POST", body, ifMatch: opts.ifMatch, idempotencyKey: opts.idempotencyKey }),
};
