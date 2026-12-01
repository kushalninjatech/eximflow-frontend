/**
 * The workspace / company (SET-02, ONB-01, SET-17, IMX-04): company profile rules, fiscal years, brand
 * images and the workspace data requests (full export, deletion with a grace period).
 */
import type { Schema } from "@/lib/api/core/typed";

export type Tenant = Schema<"TenantRead">;
export type TenantUpdate = Schema<"TenantUpdate">;
export type Address = Schema<"Address-Input">;
export type Signatory = Schema<"Signatory">;
export type SignatoryIn = Schema<"SignatoryIn">;
export type TradeRole = Schema<"TradeRole">;
export type Brand = Schema<"BrandRead">;
export type BrandImage = Schema<"BrandImageRead">;
export type DataRequest = Schema<"DataRequestRead">;
export type DataRequestStatus = Schema<"DataRequestStatus">;

export const TRADE_ROLE_LABELS: Record<TradeRole, string> = { exporter: "Exporter", importer: "Importer", trader: "Merchant trader" };

/** Brand image limits (backend `BrandSettings`): PNG or JPEG. */
export const BRAND_LIMITS = { logo: { maxBytes: 512 * 1024, label: "Logo" }, letterhead: { maxBytes: 2 * 1024 * 1024, label: "Letterhead" } } as const;
export type BrandKind = keyof typeof BRAND_LIMITS;

/** Grace period before a workspace deletion runs (backend `delete_grace`). */
export const DELETE_GRACE_DAYS = 30;

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"] as const;

/** Calendar year in which the fiscal year containing `date` started (backend `fiscal_year_start`). */
export function fiscalYearStart(date: Date | string, startMonth: number): number {
  const d = typeof date === "string" ? new Date(`${date.slice(0, 10)}T00:00:00Z`) : date;
  const month = d.getUTCMonth() + 1;
  return month >= startMonth ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
}

/** "2026-27" (April start) or "2026" (January start), as numbering and reports show it. */
export function fiscalYearLabel(date: Date | string, startMonth: number): string {
  const y = fiscalYearStart(date, startMonth);
  return startMonth === 1 ? String(y) : `${y}-${String((y + 1) % 100).padStart(2, "0")}`;
}

/** First and last day (YYYY-MM-DD) of the fiscal year containing `date`. */
export function fiscalYearRange(date: Date | string, startMonth: number): { from: string; to: string } {
  const y = fiscalYearStart(date, startMonth);
  const from = new Date(Date.UTC(y, startMonth - 1, 1));
  const to = new Date(Date.UTC(y + 1, startMonth - 1, 0));
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

/** IANA zone check through Intl (the backend answers 422 `timezone_invalid` for unknown names). */
export function isTimeZone(name: string): boolean {
  if (!name) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: name });
    return true;
  } catch {
    return false;
  }
}

/** Exactly one default signatory when there are any (backend `signatory_default_one`). */
export function signatoryErrors(list: readonly { name?: string | null; designation?: string | null; is_default?: boolean | null }[]): string | null {
  if (!list.length) return null;
  if (list.some((s) => !s.name?.trim() || !s.designation?.trim())) return "Every signatory needs a name and a designation.";
  const defaults = list.filter((s) => s.is_default).length;
  return defaults === 1 ? null : "Mark exactly one signatory as the default.";
}

/** Make one signatory the default (the others stop being default). */
export function withDefaultSignatory<T extends { is_default?: boolean }>(list: readonly T[], index: number): T[] {
  return list.map((s, i) => ({ ...s, is_default: i === index }));
}

/** Form check for the company page (SET-02) and onboarding step 1 (ONB-01). */
export function validateCompanyForm(v: TenantUpdate): Record<string, string> {
  const e: Record<string, string> = {};
  if (v.name !== undefined && !v.name?.trim()) e.name = "Enter the name people know the company by.";
  if (v.legal_name !== undefined && !v.legal_name?.trim()) e.legal_name = "Enter the legal name as registered.";
  if (v.timezone && !isTimeZone(v.timezone)) e.timezone = `${v.timezone} is not a time zone we know (use an IANA name like Asia/Kolkata).`;
  if (v.fiscal_year_start_month != null && (v.fiscal_year_start_month < 1 || v.fiscal_year_start_month > 12)) e.fiscal_year_start_month = "Choose the month your financial year starts.";
  if (v.base_currency && !/^[A-Z]{3}$/.test(v.base_currency)) e.base_currency = "Choose a currency.";
  const a = v.registered_address;
  if (a) {
    if (!a.line1?.trim()) e["registered_address.line1"] = "Enter the street address.";
    if (!a.city?.trim()) e["registered_address.city"] = "Enter the city.";
    if (!/^[A-Z]{2}$/.test(a.country ?? "")) e["registered_address.country"] = "Choose the country.";
  }
  if (v.trade_roles && !v.trade_roles.length) e.trade_roles = "Choose at least one: exporter, importer or merchant trader.";
  const s = v.signatories ? signatoryErrors(v.signatories) : null;
  if (s) e.signatories = s;
  return e;
}

/** What a company profile still lacks before documents can be issued (ONB-01 done-ness, SET-02 banner). */
export function companyGaps(t: Tenant): ("legal_name" | "registered_address" | "signatories" | "logo")[] {
  const gaps: ("legal_name" | "registered_address" | "signatories" | "logo")[] = [];
  if (!t.legal_name?.trim()) gaps.push("legal_name");
  if (!t.registered_address) gaps.push("registered_address");
  if (!t.signatories?.length) gaps.push("signatories");
  if (!t.has_logo) gaps.push("logo");
  return gaps;
}

/** One-line address as printed on documents. */
export function formatAddress(a: Schema<"Address-Output"> | Address | null | undefined): string {
  if (!a) return "";
  return [a.line1, a.line2, [a.city, a.region].filter(Boolean).join(", "), a.postal_code, a.country].filter((x) => x && String(x).trim()).join(", ");
}

/** Client-side brand image check before upload (413 / 415 from the server otherwise). */
export function checkBrandFile(kind: BrandKind, file: { size: number; type: string }): string | null {
  if (!["image/png", "image/jpeg"].includes(file.type)) return "Upload a PNG or JPEG image.";
  const max = BRAND_LIMITS[kind].maxBytes;
  if (file.size > max) return `The image is larger than ${Math.round(max / 1024)} KB.`;
  return null;
}

/** The PATCH body for only the fields that changed (so the audit log shows real changes). */
export function tenantPatch(before: Tenant, after: TenantUpdate): TenantUpdate {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(after)) {
    if (v === undefined) continue;
    if (JSON.stringify(v) !== JSON.stringify((before as Record<string, unknown>)[k] ?? null)) out[k] = v;
  }
  return out as TenantUpdate;
}

/** Data requests (IMX-04, SET-17). */
export function isOpen(r: DataRequest): boolean {
  return ["queued", "scheduled", "running", "retaining"].includes(r.status);
}

export function canCancelDeletion(r: DataRequest | null | undefined): boolean {
  return !!r && r.kind === "delete" && r.status === "scheduled";
}

export function exportDownloadable(r: DataRequest, now = Date.now()): boolean {
  return r.kind === "export" && r.status === "ready" && !!r.download_url && (!r.expires_at || Date.parse(r.expires_at) > now);
}

/** Days left in the deletion grace period (0 once due). */
export function graceDaysLeft(r: DataRequest, now = Date.now()): number | null {
  if (!r.scheduled_for) return null;
  return Math.max(0, Math.ceil((Date.parse(r.scheduled_for) - now) / 86_400_000));
}

/** The typed confirmation must equal the workspace name exactly (backend `confirmation_mismatch`). */
export function deletionConfirmed(workspaceName: string, typed: string): boolean {
  return typed === workspaceName;
}
