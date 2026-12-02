import { request } from "@/lib/api/core/http";
import type { AiRunsApi } from "./api";
import type { ActivityPage, AiRunDetail, AiRunPage } from "./types";

const enc = encodeURIComponent;

export const httpAiRunsApi: AiRunsApi = {
  // MOCK: GET /ai/runs not in openapi.json
  list: (f = {}, opts = {}) =>
    request<AiRunPage>("/ai/runs", {
      query: { desk: f.desk, job: f.job, outcome: f.outcome, status: f.status, mode: f.mode, subject_type: f.subject_type, subject_id: f.subject_id, cursor: opts.cursor, limit: opts.limit },
      signal: opts.signal,
    }),
  // MOCK: GET /ai/runs/{id} not in openapi.json
  get: (id, opts = {}) => request<AiRunDetail>(`/ai/runs/${enc(id)}`, { signal: opts.signal }),
  // MOCK: GET /ai/activity not in openapi.json
  activity: (type, id, opts = {}) => request<ActivityPage>("/ai/activity", { query: { subject_type: type, subject_id: id, cursor: opts.cursor, limit: opts.limit }, signal: opts.signal }),
};
