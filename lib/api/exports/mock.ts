import { defineMockOp } from "@/lib/api/core/ops";
import { act, audit, invalidField, mockActor, mockTable, mockUuid, nowIso, pageOf, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { Permission } from "@/lib/api/roles/logic";
import type { ExportsApi } from "./api";
import { EXPORT_RESOURCES, exportFixtures } from "./fixtures";
import { exportFileName, type ExportJob } from "./logic";

export const exportsTable = mockTable(exportFixtures, "Export");

const PERMISSION: Record<ExportJob["resource"], Permission> = { parties: "master:read", products: "master:read", shipments: "trade:read", quotations: "trade:read", sales_orders: "trade:read", invoices: "finance:read", price_lists: "master:read" };
const ROWS: Record<ExportJob["resource"], number> = { parties: 214, products: 87, shipments: 412, quotations: 133, sales_orders: 96, invoices: 205, price_lists: 6 };

/** Jobs progress with time like the worker: queued → running (1 s) → ready (3 s), link valid 1 hour. */
function progressed(e: ExportJob): ExportJob {
  if (e.status !== "queued" && e.status !== "running") return e;
  const age = Date.now() - Date.parse(e.created_at);
  if (age < 1000) return e;
  if (age < 3000) return { ...e, status: "running", started_at: e.started_at ?? nowIso() };
  const done = new Date(Date.parse(e.created_at) + 3000);
  const rows = Object.keys(e.filters ?? {}).length ? Math.ceil(ROWS[e.resource] / 3) : ROWS[e.resource];
  const next: ExportJob = { ...e, status: "ready", started_at: e.started_at ?? done.toISOString(), finished_at: done.toISOString(), row_count: rows, size_bytes: rows * e.columns.length * 24, file_name: exportFileName(e.resource, e.format, done), download_url: `/mock-downloads/${exportFileName(e.resource, e.format, done)}`, download_expires_at: new Date(Date.now() + 3_600_000).toISOString(), expires_at: new Date(done.getTime() + 7 * 86_400_000).toISOString() };
  exportsTable.put(next);
  return next;
}

export const exportsMock: ExportsApi = {
  async list(query = {}) {
    const mine = exportsTable.all().filter((e) => e.created_by === mockActor().user_id).map(progressed).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return respond(pageOf(mine, query.cursor, query.limit));
  },
  get: async (id) => respond(progressed(exportsTable.find(id))),
  resources: async () => respond(EXPORT_RESOURCES),
  create: (body) =>
    act(() => {
      const info = EXPORT_RESOURCES.find((r) => r.resource === body.resource);
      if (!info) throw invalidField("resource", "That list can't be exported.");
      requirePermission(PERMISSION[body.resource]);
      const keys = new Set(info.columns.map((c) => c.key));
      const unknown = (body.columns ?? []).find((c) => !keys.has(c));
      if (unknown) throw invalidField("columns", `${unknown} isn't a column of ${info.label.toLowerCase()}.`);
      const badFilter = Object.keys(body.filters ?? {}).find((k) => !info.filters.includes(k) && (body.filters as Record<string, unknown>)[k] !== undefined);
      if (badFilter) throw invalidField("filters", `${info.label} can't be filtered by ${badFilter}.`);
      if (exportsTable.all().filter((e) => e.status === "queued" || e.status === "running").length >= 3) throw problem(429, "You have 3 exports running. Wait for one to finish.", { code: "too_many_exports" });
      const columns = body.columns?.length ? body.columns : info.columns.filter((c) => c.default).map((c) => c.key);
      const job: ExportJob = { id: mockUuid(), resource: body.resource, resource_label: info.label, format: body.format ?? "csv", columns, filters: (body.filters ?? {}) as Record<string, unknown>, status: "queued", created_by: mockActor().user_id, created_at: nowIso(), started_at: null, finished_at: null, row_count: null, size_bytes: null, file_name: null, error: null, expires_at: null, download_url: null, download_expires_at: null };
      exportsTable.insert(job);
      audit({ subject_type: "export", subject_id: job.id, action: "create", summary: `Exported ${info.label.toLowerCase()} (${job.format.toUpperCase()})` });
      return job;
    }),
};

export function registerExportsMockOps(): void {
  defineMockOp("list_exports", ({ query }) => exportsMock.list(query));
  defineMockOp("get_export", ({ path }) => exportsMock.get(path!.export_id));
  defineMockOp("list_export_resources", () => exportsMock.resources());
  defineMockOp("create_export", ({ body }) => exportsMock.create(body!));
}
registerExportsMockOps();
