/**
 * Autonomy over HTTP: the typed client for what openapi.json publishes; `request()` for the AG1 endpoints that
 * are planned (backend docs/plans/AI-agentic.md, AG1.2–AG1.3) but not in the contract yet.
 */
import { api } from "@/lib/api/core/typed";
import { request } from "@/lib/api/core/http";
import { callOp } from "@/lib/api/core/ops";
import type { AutonomyApi } from "./api";
import type { AiWorkspaceSettings, AutomationReadiness, Policy, ShadowSample } from "./types";

const enc = encodeURIComponent;

export const httpAutonomyApi: AutonomyApi = {
  setPolicy: async (key, body) => (await api.put("/automations/{key}/policy", { path: { key }, body })) as Policy,
  suggestions: (opts = {}) => api.get("/automations/suggestions", { signal: opts.signal }),
  // MOCK: GET /automations/{key}/readiness not in openapi.json
  readiness: (key, opts = {}) => request<AutomationReadiness>(`/automations/${enc(key)}/readiness`, { signal: opts.signal }),
  accuracy: (opts = {}) => callOp("get_accuracy", { signal: opts.signal }),
  samples: (job, filters = {}, opts = {}) =>
    callOp("list_accuracy_samples", { path: { job }, query: { verdict: filters.verdict, critical: filters.critical, cursor: opts.cursor, limit: opts.limit }, signal: opts.signal }),
  // MOCK: POST /ai/accuracy/samples/{id}/review not in openapi.json (backend #50)
  reviewSample: (id) => request<ShadowSample>(`/ai/accuracy/samples/${enc(id)}/review`, { method: "POST" }),
  // MOCK: GET /ai/settings not in openapi.json
  settings: (opts = {}) => request<AiWorkspaceSettings>("/ai/settings", { signal: opts.signal }),
  // MOCK: PUT /ai/settings not in openapi.json
  saveSettings: (body, opts) => request<AiWorkspaceSettings>("/ai/settings", { method: "PUT", body, ifMatch: opts.ifMatch }),
};
