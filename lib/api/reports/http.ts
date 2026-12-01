/**
 * Reports over the real API. Typed operations where the contract has them (saved views, export status,
 * receivables ageing, approvals); `request()` with the planned paths (API_PLAN §14, backend wave B3A / P1-W3)
 * for the rest, each marked `// MOCK:` until openapi.json lists it — then swap to `callOp` with the new ids.
 */
import { request } from "@/lib/api/core/http";
import { callOp } from "@/lib/api/core/ops";
import type { Page } from "@/lib/api/core/types";
import type { ReportsApi } from "./api";
import { ageingToRows, type AgeingReport } from "./ageing";
import { reportDefinition } from "./catalogue";
import { reportQueryToParams } from "./logic";
import { runPipeline } from "./pipeline";
import type {
  Dashboard,
  ReportAskResult,
  ReportCatalogue,
  ReportExportJob,
  ReportQuery,
  ReportResult,
  ReportSchedule,
  ReportSummary,
  ScheduleRun,
} from "./types";
import { createViewVia, deleteViewVia, listViewsVia, updateViewVia } from "./views";

const enc = encodeURIComponent;

/**
 * RPT-06 on `GET /payments/ageing` (group_by=buyer): every page, then the same mapping and pipeline as the
 * mock. The endpoint filters by one currency; other filters (several currencies, overdue only) apply here.
 */
async function ageingOverHttp(query: ReportQuery, signal?: AbortSignal): Promise<ReportResult> {
  const def = reportDefinition("ageing")!;
  const currencies = Array.isArray(query.filters?.currency) ? query.filters.currency : [];
  let cursor: string | null = null;
  let report: AgeingReport | null = null;
  for (let page = 0; page < 20; page++) {
    const next: AgeingReport = await callOp("payments_ageing", {
      query: { group_by: "buyer", currency: currencies.length === 1 ? currencies[0] : null, rate_source: query.rate_source ?? null, cursor, limit: 200 },
      signal,
    });
    report = report ? { ...next, groups: [...report.groups, ...next.groups] } : next;
    cursor = next.next_cursor ?? null;
    if (!cursor) break;
  }
  const r = report!;
  const { rows, rates, missingRates } = ageingToRows(r);
  return runPipeline(def, rows, query, {
    // The endpoint withholds amounts from roles without finance:read; the pipeline then hides those columns.
    permissions: r.amounts_visible ? ["trade:read", "finance:read"] : ["trade:read"],
    today: r.as_of,
    timeZone: r.time_zone,
    baseCurrency: r.base_currency,
    generatedAt: new Date().toISOString(),
    rates,
    missingRates,
  });
}

export const reportsHttp: ReportsApi = {
  // MOCK: GET /reports not in openapi.json (RPT-01, API_PLAN §14 "new").
  catalogue: (signal) => request<ReportCatalogue>("/reports", { signal }),

  run: (key, query, signal) =>
    key === "ageing"
      ? ageingOverHttp(query, signal)
      : // MOCK: GET /reports/{key}?<filters>&group_by&sort&q&cursor&limit not in openapi.json (RPT-02–14).
        request<ReportResult>(`/reports/${enc(key)}`, { query: reportQueryToParams(null, query), signal }),

  // MOCK: POST /reports/ask {question} not in openapi.json (AI twin; "questions answered as reports", AG2).
  ask: (question, signal) => request<ReportAskResult>("/reports/ask", { method: "POST", body: { question }, signal, idempotencyKey: false }),

  // MOCK: POST /reports/{key}/summary not in openapi.json (AI twin: findings with evidence rows).
  summary: (key, query, signal) => request<ReportSummary>(`/reports/${enc(key)}/summary`, { method: "POST", body: { query: reportQueryToParams(null, { ...query, cursor: null, limit: null }) }, signal, idempotencyKey: false }),

  // MOCK: POST /exports {report: key, format: xlsx|csv|pdf, query} — `report` and `pdf` are not in ExportCreate yet
  // (API_PLAN §14 "change: the report key comes with the reports").
  startExport: (req, opts) =>
    request<ReportExportJob>("/exports", {
      method: "POST",
      body: { report: req.report, format: req.format, filters: reportQueryToParams(null, { ...req.query, cursor: null, limit: null }), columns: req.columns ?? null, saved_view_id: req.saved_view_id ?? null },
      idempotencyKey: opts?.idempotencyKey,
    }),
  getExport: async (id, signal) => (await callOp("get_export", { path: { export_id: id }, signal })) as unknown as ReportExportJob,

  listViews: (key, signal) => listViewsVia(key, signal),
  createView: (key, body, opts) => createViewVia(key, body, opts),
  updateView: (key, id, body, ifMatch) => updateViewVia(key, id, body, ifMatch),
  deleteView: (id) => deleteViewVia(id),

  // MOCK: GET /report-schedules not in openapi.json (RPT-15, P1-W3).
  listSchedules: (q, signal) => request<Page<ReportSchedule>>("/report-schedules", { query: { ...q }, signal }),
  // MOCK: GET /report-schedules/{id} not in openapi.json.
  getSchedule: (id, signal) => request<ReportSchedule>(`/report-schedules/${enc(id)}`, { signal }),
  // MOCK: POST /report-schedules not in openapi.json.
  createSchedule: (body, opts) => request<ReportSchedule>("/report-schedules", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /report-schedules/{id} not in openapi.json.
  updateSchedule: (id, body, ifMatch) => request<ReportSchedule>(`/report-schedules/${enc(id)}`, { method: "PATCH", body, ifMatch }),
  // MOCK: POST /report-schedules/{id}/pause not in openapi.json.
  pauseSchedule: (id, ifMatch) => request<ReportSchedule>(`/report-schedules/${enc(id)}/pause`, { method: "POST", ifMatch, idempotencyKey: false }),
  // MOCK: POST /report-schedules/{id}/resume not in openapi.json.
  resumeSchedule: (id, ifMatch) => request<ReportSchedule>(`/report-schedules/${enc(id)}/resume`, { method: "POST", ifMatch, idempotencyKey: false }),
  // Approvals are real (`approve`, `reject` on /approvals/{id}); the schedule is re-read afterwards.
  approveSchedule: async (s) => {
    if (s.approval_id) await callOp("approve", { path: { approval_id: s.approval_id }, body: { allow_similar: false } });
    return reportsHttp.getSchedule(s.id);
  },
  rejectSchedule: async (s, reason) => {
    if (s.approval_id) await callOp("reject", { path: { approval_id: s.approval_id }, body: { reason } });
    return reportsHttp.getSchedule(s.id);
  },
  // MOCK: POST /report-schedules/{id}/send-now not in openapi.json.
  sendScheduleNow: (id, opts) => request<ScheduleRun>(`/report-schedules/${enc(id)}/send-now`, { method: "POST", idempotencyKey: opts?.idempotencyKey }),
  // MOCK: DELETE /report-schedules/{id} not in openapi.json (archives).
  archiveSchedule: async (id, ifMatch) => {
    await request(`/report-schedules/${enc(id)}`, { method: "DELETE", ifMatch });
  },
  // MOCK: POST /report-schedules/{id}/restore not in openapi.json.
  restoreSchedule: (id) => request<ReportSchedule>(`/report-schedules/${enc(id)}/restore`, { method: "POST", idempotencyKey: false }),
  // MOCK: GET /report-schedules/{id}/runs not in openapi.json.
  listScheduleRuns: (id, q, signal) => request<Page<ScheduleRun>>(`/report-schedules/${enc(id)}/runs`, { query: { cursor: q.cursor, limit: q.limit }, signal }),

  members: async (signal) => {
    const list = await callOp("list_members", { signal });
    return list.filter((m) => m.status === "active").map((m) => ({ id: m.user_id, email: m.email, name: m.full_name }));
  },
  // MOCK: GET /dashboards not in openapi.json (owner dashboard, Build Map #171 / B3B).
  listDashboards: async (q, signal) => (await request<{ items: Dashboard[] }>("/dashboards", { query: { include_archived: q.include_archived }, signal })).items,
  // MOCK: GET /dashboards/{id} not in openapi.json.
  getDashboard: (id, signal) => request<Dashboard>(`/dashboards/${enc(id)}`, { signal }),
  // MOCK: POST /dashboards not in openapi.json.
  createDashboard: (body, opts) => request<Dashboard>("/dashboards", { method: "POST", body, idempotencyKey: opts?.idempotencyKey }),
  // MOCK: PATCH /dashboards/{id} not in openapi.json.
  updateDashboard: (id, body, ifMatch) => request<Dashboard>(`/dashboards/${enc(id)}`, { method: "PATCH", body, ifMatch }),
  // MOCK: DELETE /dashboards/{id} not in openapi.json (archives; 409 has_dependents).
  archiveDashboard: async (id, ifMatch) => {
    await request(`/dashboards/${enc(id)}`, { method: "DELETE", ifMatch });
  },
  // MOCK: POST /dashboards/{id}/restore not in openapi.json.
  restoreDashboard: (id) => request<Dashboard>(`/dashboards/${enc(id)}/restore`, { method: "POST", idempotencyKey: false }),
};
