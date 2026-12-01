import { DAY, fromNow, HOUR } from "@/lib/api/core/mock";
import { fixtureId } from "@/lib/api/setup/mock-kit";
import type { ExportJob, ExportResourceInfo } from "./logic";

const col = (key: string, label: string, d = true) => ({ key, label, default: d });

export const EXPORT_RESOURCES: ExportResourceInfo[] = [
  { resource: "parties", label: "Parties", filters: ["q", "role", "country", "include_inactive", "created_from", "created_to"], columns: [col("legal_name", "Legal name"), col("display_name", "Short name"), col("roles", "Roles"), col("country", "Country"), col("default_currency", "Currency"), col("payment_terms_days", "Payment days"), col("is_active", "Active"), col("website", "Website", false), col("credit_limit_amount", "Credit limit", false), col("created_at", "Created", false)] },
  { resource: "products", label: "Products", filters: ["q", "category", "is_dg", "created_from", "created_to"], columns: [col("sku", "SKU"), col("name", "Name"), col("category", "Category"), col("hs_code", "HS code"), col("unit", "Unit"), col("origin_country", "Origin"), col("is_dg", "Dangerous goods"), col("cas_number", "CAS number", false), col("grade", "Grade", false)] },
  { resource: "shipments", label: "Shipments", filters: ["q", "status", "customer_id", "trade_direction", "created_from", "created_to"], columns: [col("ref", "Reference"), col("customer", "Customer"), col("status", "Status"), col("pol", "Port of loading"), col("pod", "Port of discharge"), col("etd", "ETD"), col("eta", "ETA"), col("incoterm", "Incoterm", false)] },
  { resource: "quotations", label: "Quotations", filters: ["q", "status", "customer_id", "created_from", "created_to"], columns: [col("ref", "Reference"), col("customer", "Customer"), col("status", "Status"), col("currency", "Currency"), col("total", "Total"), col("valid_until", "Valid until")] },
  { resource: "sales_orders", label: "Sales orders", filters: ["q", "status", "customer_id", "created_from", "created_to"], columns: [col("ref", "Reference"), col("customer", "Customer"), col("status", "Status"), col("currency", "Currency"), col("total", "Total")] },
  { resource: "invoices", label: "Invoices", filters: ["q", "status", "customer_id", "created_from", "created_to"], columns: [col("ref", "Reference"), col("customer", "Customer"), col("status", "Status"), col("currency", "Currency"), col("total", "Total"), col("outstanding", "Outstanding"), col("due_date", "Due")] },
  { resource: "price_lists", label: "Price lists", filters: ["q", "status"], columns: [col("ref", "Reference"), col("name", "Name"), col("currency", "Currency"), col("valid_from", "Valid from"), col("valid_to", "Valid to")] },
];

export function exportFixtures(): ExportJob[] {
  const base = { created_by: fixtureId(1, 1), error: null, filters: {} };
  return [
    { ...base, id: fixtureId(54, 1), resource: "shipments", resource_label: "Shipments", format: "xlsx", columns: ["ref", "customer", "status", "etd", "eta"], filters: { status: ["in_transit"] }, status: "ready", row_count: 38, size_bytes: 24_310, file_name: "shipments-in-transit.xlsx", created_at: fromNow(-2 * HOUR), started_at: fromNow(-2 * HOUR), finished_at: fromNow(-2 * HOUR + 4000), expires_at: fromNow(5 * DAY), download_url: "/mock-downloads/shipments-in-transit.xlsx", download_expires_at: fromNow(2 * HOUR) },
    { ...base, id: fixtureId(54, 2), resource: "parties", resource_label: "Parties", format: "csv", columns: ["legal_name", "country", "roles"], status: "expired", row_count: 214, size_bytes: 18_102, file_name: "parties.csv", created_at: fromNow(-12 * DAY), started_at: fromNow(-12 * DAY), finished_at: fromNow(-12 * DAY + 3000), expires_at: fromNow(-5 * DAY), download_url: null, download_expires_at: null },
    { ...base, id: fixtureId(54, 3), resource: "invoices", resource_label: "Invoices", format: "xlsx", columns: ["ref", "customer", "total"], status: "failed", row_count: null, size_bytes: null, file_name: null, error: "The export took too long. Narrow the date range and try again.", created_at: fromNow(-3 * DAY), started_at: fromNow(-3 * DAY), finished_at: fromNow(-3 * DAY + 60_000), expires_at: null, download_url: null, download_expires_at: null },
  ];
}
