/**
 * The risk mock adapter: the in-memory state (state.ts) behind the same interface as http, with latency and deep
 * copies so the UI sees what it would see from the API.
 */
import type { RiskApi } from "../api";
import { run } from "../mock-kit";
import * as s from "./state";

export const mockRiskApi: RiskApi = {
  listScreeningLists: () => run(() => s.listScreeningLists()),
  listScreenings: (filters, opts = {}) => run(() => s.listScreenings(filters, opts)),
  getScreening: (id) => run(() => s.getScreening(id)),
  listPartyScreenings: (partyId) => run(() => s.listPartyScreenings(partyId)),
  runScreening: (partyId, body, opts = {}) => run(() => s.runScreening(partyId, body, opts.idempotencyKey)),
  decideMatch: (matchId, body, opts) => run(() => s.decideMatch(matchId, body, opts.ifMatch)),

  listPolicies: (filters, opts = {}) => run(() => s.listPolicies(filters, opts)),
  getPolicy: (id) => run(() => s.getPolicy(id)),
  createPolicy: (body, opts = {}) => run(() => s.createPolicy(body, opts.idempotencyKey)),
  updatePolicy: (id, body, opts) => run(() => s.updatePolicy(id, body, opts.ifMatch)),
  archivePolicy: (id, opts) => run(() => s.archivePolicy(id, opts.ifMatch)),

  listDeclarations: (filters, opts = {}) => run(() => s.listDeclarations(filters, opts)),
  getDeclaration: (id) => run(() => s.getDeclaration(id)),
  createDeclaration: (body, opts = {}) => run(() => s.createDeclaration(body, opts.idempotencyKey)),
  updateDeclaration: (id, body, opts) => run(() => s.updateDeclaration(id, body, opts.ifMatch)),
  archiveDeclaration: (id, opts) => run(() => s.archiveDeclaration(id, opts.ifMatch)),
  transitionDeclaration: (id, body, opts) => run(() => s.transitionDeclaration(id, body, opts.ifMatch)),
};
