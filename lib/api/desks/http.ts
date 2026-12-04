/** Desks over HTTP. None of these paths is in openapi.json yet (AG1.1 runtime, AG2 desks). */
import { request } from "@/lib/api/core/http";
import { deskFeatureKey } from "@/lib/api/autonomy/catalogue";
import type { DesksApi } from "./api";
import type { DeskAccuracyOverview, DeskCase, DeskCasePage, DeskRead, DeskTurn, DeskTurnPage, NextSteps } from "./types";

const enc = encodeURIComponent;
const NEXT_STEPS_PATH = { shipment: "/shipments", invoice: "/invoices", requirement: "/orders/requirements" } as const;

export const httpDesksApi: DesksApi = {
  // MOCK: desk planner accuracy has no endpoint; /ai/accuracy measures 7 other jobs. Nothing to show over http yet.
  accuracy: async (): Promise<DeskAccuracyOverview> => ({ window_days: 30, as_of: new Date().toISOString(), jobs: [] }),
  // MOCK: GET /desks not in openapi.json
  desks: (opts = {}) => request<DeskRead[]>("/desks", { signal: opts.signal }),
  // MOCK: PUT /ai/features/{desk}_desk with {mode} — desk keys and `mode` are not in openapi.json yet (AG1.2)
  setMode: (desk, mode) => request<DeskRead>(`/ai/features/${deskFeatureKey(desk)}`, { method: "PUT", body: { enabled: mode !== "off", mode } }),
  // MOCK: GET /desk-cases not in openapi.json
  cases: (f = {}, opts = {}) =>
    request<DeskCasePage>("/desk-cases", { query: { desk: f.desk, status: f.status, subject_type: f.subject_type, subject_id: f.subject_id, cursor: opts.cursor, limit: opts.limit }, signal: opts.signal }),
  // MOCK: GET /desk-cases/{case_id} not in openapi.json
  getCase: (id, opts = {}) => request<DeskCase>(`/desk-cases/${enc(id)}`, { signal: opts.signal }),
  // MOCK: GET /desk-cases/{case_id}/turns not in openapi.json
  caseTurns: (id, opts = {}) => request<DeskTurnPage>(`/desk-cases/${enc(id)}/turns`, { query: { cursor: opts.cursor, limit: opts.limit }, signal: opts.signal }),
  // MOCK: GET /desks/{desk}/turns not in openapi.json
  deskTurns: (desk, opts = {}) => request<DeskTurnPage>(`/desks/${enc(desk)}/turns`, { query: { cursor: opts.cursor, limit: opts.limit }, signal: opts.signal }),
  // MOCK: POST /desk-cases/{case_id}/pause not in openapi.json
  pause: (id, opts = {}) => request<DeskCase>(`/desk-cases/${enc(id)}/pause`, { method: "POST", ifMatch: opts.ifMatch, idempotencyKey: opts.idempotencyKey }),
  // MOCK: POST /desk-cases/{case_id}/resume not in openapi.json
  resume: (id, opts = {}) => request<DeskCase>(`/desk-cases/${enc(id)}/resume`, { method: "POST", ifMatch: opts.ifMatch, idempotencyKey: opts.idempotencyKey }),
  // MOCK: POST /desk-cases/{case_id}/wake not in openapi.json
  wake: (id) => request<DeskTurn>(`/desk-cases/${enc(id)}/wake`, { method: "POST" }),
  // MOCK: GET /shipments/{id}/next-steps, /invoices/{id}/next-steps, /orders/requirements/{id}/next-steps not in openapi.json
  nextSteps: (type, id, desk, opts = {}) => request<NextSteps>(`${NEXT_STEPS_PATH[type]}/${enc(id)}/next-steps`, { query: { desk: desk ?? undefined }, signal: opts.signal }),
};
