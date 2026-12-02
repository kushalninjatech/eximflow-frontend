/**
 * Audit log (SET-14; record History tabs W-06 use the same endpoint with a subject): who changed what, when,
 * field by field, AI changes marked. The API filters by subject and actor; text search and actor kind are
 * applied to the loaded pages, and "Export" writes the loaded rows to CSV in the browser.
 */
import type { Schema } from "@/lib/api/core/typed";

export type AuditEntry = Schema<"AuditEntryRead">;
export type FieldChange = Schema<"FieldChangeRead">;
export type ActorType = Schema<"ActorType">;

export const SUBJECT_LABELS: Record<string, string> = {
  tenant: "Company",
  company_registration: "Registration",
  company_bank_account: "Bank account",
  membership: "User",
  invitation: "Invitation",
  approval_limits: "Approval limits",
  numbering_series: "Numbering",
  payment_term: "Payment term",
  document_template: "Document template",
  message_template: "Message template",
  fx_rate: "Exchange rate",
  rule_pack: "Rule pack",
  rule_suggestion: "Rule suggestion",
  check_rule: "Document check",
  integration: "Integration",
  import: "Import",
  export: "Export",
  tenant_data_request: "Workspace data",
  location: "Location",
  role: "Role",
  shipment: "Shipment",
  party: "Party",
  invoice: "Invoice",
  document: "Document",
};

export function subjectLabel(t: string): string {
  return SUBJECT_LABELS[t] ?? t.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

/** A value as the diff shows it: masked fields say so, empty says "Not stated". */
export function showValue(v: unknown, masked = false): string {
  if (masked) return "Changed (hidden)";
  if (v === null || v === undefined || v === "") return "Not stated";
  if (Array.isArray(v)) return v.map((x) => (typeof x === "object" ? JSON.stringify(x) : String(x))).join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  if (typeof v === "boolean") return v ? "Yes" : "No";
  return String(v);
}

export interface AuditFilter {
  q?: string;
  actor_type?: ActorType | "all";
  subject_type?: string;
}

/** Client-side filters over loaded pages (every word must match summary, subject or field labels). */
export function matchesAudit(e: AuditEntry, f: AuditFilter, names: Record<string, string> = {}): boolean {
  if (f.actor_type && f.actor_type !== "all" && e.actor_type !== f.actor_type) return false;
  if (f.subject_type && e.subject_type !== f.subject_type) return false;
  const words = (f.q ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [e.summary, e.action, subjectLabel(e.subject_type), e.actor_id ? names[e.actor_id] : e.actor_type === "ai" ? "AI" : "system", ...(e.diffs ?? []).map((d) => d.label)].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}

/** Group by day (YYYY-MM-DD in the given zone) for the timeline layout. */
export function groupByDay(entries: readonly AuditEntry[], timeZone = "UTC"): { day: string; items: AuditEntry[] }[] {
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
  const out = new Map<string, AuditEntry[]>();
  for (const e of entries) {
    const d = fmt.format(new Date(e.created_at));
    out.set(d, [...(out.get(d) ?? []), e]);
  }
  return [...out].map(([day, items]) => ({ day, items }));
}

const csvCell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** CSV of the loaded rows (one line per field change), for "Export" on SET-14. */
export function auditToCsv(entries: readonly AuditEntry[], names: Record<string, string> = {}): string {
  const lines = [["When (UTC)", "Who", "Record", "Record id", "What", "Field", "Before", "After"].join(",")];
  for (const e of entries) {
    const who = e.actor_type === "ai" ? "AI" : e.actor_type === "system" ? "System" : (e.actor_id && names[e.actor_id]) || "Person";
    const base = [e.created_at, who, subjectLabel(e.subject_type), e.subject_id ?? "", e.summary ?? e.action];
    const diffs = e.diffs?.length ? e.diffs : [null];
    for (const d of diffs) lines.push([...base, d?.label ?? "", d ? showValue(d.old, d.masked) : "", d ? showValue(d.new, d.masked) : ""].map((x) => csvCell(String(x))).join(","));
  }
  return lines.join("\n");
}
