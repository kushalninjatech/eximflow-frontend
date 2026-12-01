/**
 * Mock mode: export jobs belong to F0 patterns' store (`lib/api/exports`, the "Export" button on every list),
 * so IMX-01's history must show the same jobs. This adapter calls whatever mock is registered for the export
 * operations; until F0 patterns lands in this branch, a minimal stand-in registers them.
 */
import { callOp, defineMockOp, hasMockOp } from "@/lib/api/core/ops";
import type { Schema } from "@/lib/api/core/typed";
import { mockActor, mockTable, mockUuid, nowIso, pageOf, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { Permission } from "@/lib/api/roles/logic";
import type { ExportsApi } from "./api";
import { exportFileName, type ExportJob, type ExportResource, type ExportResourceInfo } from "./logic";

const PERMISSION: Record<ExportResource, Permission> = { parties: "master:read", products: "master:read", shipments: "trade:read", quotations: "trade:read", sales_orders: "trade:read", invoices: "finance:read", price_lists: "master:read" };

/* F0-STANDIN: replace with lib/api/exports (F0 patterns' export store and mock ops) once fe/f0-patterns merges. */
const col = (key: string, label: string, d = true) => ({ key, label, default: d });
const STANDIN_RESOURCES: ExportResourceInfo[] = [
  { resource: "parties", label: "Parties", filters: ["q", "role", "country", "include_inactive"], columns: [col("legal_name", "Legal name"), col("roles", "Roles"), col("country", "Country"), col("default_currency", "Currency"), col("website", "Website", false)] },
  { resource: "products", label: "Products", filters: ["q", "category", "is_dg", "include_inactive"], columns: [col("sku", "SKU"), col("name", "Name"), col("hs_code", "HS code"), col("unit", "Unit")] },
  { resource: "shipments", label: "Shipments", filters: ["q", "status", "trade_direction", "created_from", "created_to"], columns: [col("ref", "Reference"), col("buyer", "Buyer"), col("etd", "ETD"), col("eta", "ETA")] },
  { resource: "quotations", label: "Quotations", filters: ["q", "status", "customer_id"], columns: [col("number", "Number"), col("customer", "Customer"), col("total", "Total")] },
  { resource: "sales_orders", label: "Sales orders", filters: ["q", "status", "customer_id"], columns: [col("number", "Number"), col("customer", "Customer"), col("total", "Total")] },
  { resource: "invoices", label: "Invoices", filters: ["q", "status", "customer_id"], columns: [col("number", "Number"), col("customer", "Customer"), col("balance", "Balance")] },
  { resource: "price_lists", label: "Price lists", filters: ["q"], columns: [col("name", "Name"), col("currency", "Currency")] },
];
const standinJobs = mockTable<ExportJob>(() => [], "Export");

function progressed(e: ExportJob): ExportJob {
  if (e.status !== "queued" && e.status !== "running") return e;
  const done = new Date();
  const next: ExportJob = { ...e, status: "ready", started_at: e.created_at, finished_at: done.toISOString(), row_count: 38, size_bytes: 18_420, file_name: exportFileName(e.resource, e.format, done), download_url: `/mock-downloads/${exportFileName(e.resource, e.format, done)}`, download_expires_at: new Date(Date.now() + 3_600_000).toISOString(), expires_at: new Date(Date.now() + 7 * 86_400_000).toISOString() };
  standinJobs.put(next);
  return next;
}

function registerStandin(): void {
  if (!hasMockOp("list_export_resources")) defineMockOp("list_export_resources", () => respond(STANDIN_RESOURCES));
  if (!hasMockOp("list_exports")) defineMockOp("list_exports", ({ query }) => respond(pageOf(standinJobs.all().map(progressed), query?.cursor, query?.limit)));
  if (!hasMockOp("get_export")) defineMockOp("get_export", ({ path }) => respond(progressed(standinJobs.find(path!.export_id))));
  if (!hasMockOp("create_export")) {
    defineMockOp("create_export", ({ body }) => {
      const info = STANDIN_RESOURCES.find((r) => r.resource === body!.resource);
      if (!info) throw problem(422, "That list can't be exported.");
      const job: ExportJob = { id: mockUuid(), resource: body!.resource, resource_label: info.label, format: body!.format ?? "csv", columns: body!.columns?.length ? body!.columns : info.columns.filter((c) => c.default).map((c) => c.key), filters: (body!.filters ?? {}) as ExportJob["filters"], status: "queued", created_by: mockActor().user_id, created_at: nowIso(), started_at: null, finished_at: null, row_count: null, size_bytes: null, file_name: null, error: null, expires_at: null, download_url: null, download_expires_at: null };
      standinJobs.insert(job);
      return respond(job);
    });
  }
}
/* end F0-STANDIN */

// Register at load unless F0 patterns already did; if theirs loads later it replaces these.
registerStandin();

export const exportsMock: ExportsApi = {
  list: (query) => {
    registerStandin();
    return callOp("list_exports", { query });
  },
  get: (id) => {
    registerStandin();
    return callOp("get_export", { path: { export_id: id } });
  },
  resources: () => {
    registerStandin();
    return callOp("list_export_resources");
  },
  create: async (body) => {
    registerStandin();
    // The resource's read permission, as the server checks it (`export_service`).
    requirePermission(PERMISSION[body.resource]);
    return callOp("create_export", { body: body as Schema<"ExportCreate"> });
  },
};
