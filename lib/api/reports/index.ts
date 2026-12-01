/**
 * Reports domain (screen group O, RPT-01…RPT-15): report catalogue, report runs with filters, group-by, totals
 * and charts, exports, saved report views, scheduled reports and dashboards. One interface (`ReportsApi`) with
 * two adapters chosen per call by the API mode; screens use the hooks in `@/lib/api/reports/hooks` and the pure
 * logic exported here.
 */
import { getApiMode } from "@/lib/api/core/config";
import type { ReportsApi } from "./api";
import { reportsHttp } from "./http";
import { reportsMockApi } from "./mock";
import { registerReportsStream } from "./stream";

export type { CreateOpts, ReportMember, ReportsApi } from "./api";
export type * from "./types";
export * from "./catalogue";
export * from "./logic";
export { reportHighlights, interpretQuestion, headlineMeasure, MAIN_DATE_FILTER } from "./insights";
export { ageingToRows, buildAgeingReport, AGEING_BUCKET_LABELS, type AgeingReport } from "./ageing";
export { runPipeline, type EngineRow, type PipelineContext } from "./pipeline";
export { reportsHttp } from "./http";
export { reportsMockApi, reportsMock, resetReportsMock, reportCsv } from "./mock";
export { REPORT_STREAM_RULES, REPORT_SOURCE_EVENTS, reportKeysForEvent, registerReportsStream } from "./stream";

/** The adapter for the current mode, chosen on every call (tests and the dev catalogue flip modes at runtime). */
export const reportsApi: ReportsApi = new Proxy({} as ReportsApi, {
  get(_t, prop) {
    const impl = getApiMode() === "http" ? reportsHttp : reportsMockApi;
    const v = (impl as unknown as Record<PropertyKey, unknown>)[prop];
    return typeof v === "function" ? v.bind(impl) : v;
  },
});

registerReportsStream();
