/** The claims mock adapter: state.ts behind the same interface as http, with latency and deep copies. */
import { run } from "@/lib/api/risk/mock-kit";
import type { ClaimsApi } from "../api";
import * as s from "./state";

export const mockClaimsApi: ClaimsApi = {
  list: (filters, opts = {}) => run(() => s.listClaims(filters, opts)),
  board: (groupBy, filters) => run(() => s.claimBoard(groupBy, filters)),
  get: (id) => run(() => s.getClaim(id)),
  create: (body, opts = {}) => run(() => s.createClaim(body, opts.idempotencyKey)),
  update: (id, body, opts) => run(() => s.updateClaim(id, body, opts.ifMatch)),
  archive: (id, opts) => run(() => s.archiveClaim(id, opts.ifMatch)),
  transition: (id, body, opts) => run(() => s.transitionClaim(id, body, opts.ifMatch)),
  settle: (id, body, opts) => run(() => s.settleClaim(id, body, opts.ifMatch)),
  decideSettlement: (id, body, opts) => run(() => s.decideSettlement(id, body, opts.ifMatch)),
  addRecovery: (id, body, opts = {}) => run(() => s.addRecovery(id, body, opts.idempotencyKey)),
  addEvidence: (id, body, opts = {}) => run(() => s.addEvidence(id, body, opts.idempotencyKey)),
  removeEvidence: (id, evidenceId) => run(() => s.removeEvidence(id, evidenceId)),
};
