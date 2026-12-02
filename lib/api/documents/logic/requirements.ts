/**
 * The required documents editor (DOC-12): add a document the rules don't ask for, set owner/due date/note, mark one
 * not needed (waive) with a reason. The shipment's checklist status follows its documents (ADR 0041).
 */
import type { DocumentStatus, RequiredDocStatus, RequiredDocument, RequirementCreate, RequirementUpdate } from "../types";

/** Fields any requirement takes; the others only on one a person added (the rules decide the rest). */
export const ALWAYS_EDITABLE: readonly (keyof RequirementUpdate)[] = ["owner_user_id", "due_at", "note"];
export const MANUAL_ONLY: readonly (keyof RequirementUpdate)[] = ["name", "level", "needed_by_stage", "provider"];

export type RequirementProblem = "already_required" | "code_required" | "stage_required" | "rule_field" | "reason_required" | "approved" | "not_waived" | "due_in_past";

export function validateCreate(body: Partial<RequirementCreate>, existing: readonly Pick<RequiredDocument, "document_type_code">[], now = new Date()): RequirementProblem | null {
  if (!body.document_type_code?.trim()) return "code_required";
  if (!body.needed_by_stage) return "stage_required";
  if (existing.some((d) => d.document_type_code === body.document_type_code)) return "already_required";
  if (body.due_at && Date.parse(body.due_at) < now.getTime() - 86_400_000) return "due_in_past";
  return null;
}

/** Fields of the change a rule-made requirement can't take (409 in the API). */
export function refusedFields(doc: Pick<RequiredDocument, "added_manually">, change: RequirementUpdate): (keyof RequirementUpdate)[] {
  if (doc.added_manually) return [];
  return MANUAL_ONLY.filter((f) => change[f] !== undefined && change[f] !== null);
}

export function validateWaive(doc: Pick<RequiredDocument, "status">, reason: string | null | undefined): RequirementProblem | null {
  if (doc.status === "approved") return "approved";
  if ((reason ?? "").trim().length < 3) return "reason_required";
  return null;
}

/** The checklist status a document's own status gives its requirement (none → missing). */
export function statusFromDocument(status: DocumentStatus | null | undefined): RequiredDocStatus {
  switch (status) {
    case null:
    case undefined:
    case "not_started":
    case "requested":
    case "rejected":
      return "missing";
    case "draft":
      return "received";
    case "in_review":
    case "discrepancy":
      return "in_review";
    case "approved":
    case "issued":
    case "submitted":
    case "accepted":
      return "approved";
    case "not_required":
      return "waived";
  }
}

export const settled = (d: Pick<RequiredDocument, "status">) => d.status === "approved" || d.status === "waived";

export function isOverdue(d: Pick<RequiredDocument, "due_at" | "status">, now = new Date()): boolean {
  return !!d.due_at && !settled(d) && Date.parse(d.due_at) < now.getTime();
}

/** The editor's order: overdue first, then missing before in progress, then by due date, then name. */
export function sortForEditor<T extends Pick<RequiredDocument, "status" | "due_at" | "name">>(docs: readonly T[], now = new Date()): T[] {
  const rank: Record<RequiredDocStatus, number> = { missing: 0, received: 1, in_review: 2, approved: 3, waived: 4 };
  return [...docs].sort(
    (a, b) =>
      Number(isOverdue(b, now)) - Number(isOverdue(a, now)) ||
      rank[a.status] - rank[b.status] ||
      (a.due_at ? Date.parse(a.due_at) : Infinity) - (b.due_at ? Date.parse(b.due_at) : Infinity) ||
      a.name.localeCompare(b.name),
  );
}

/** Apply an update to a requirement (optimistic edit in the drawer). */
export function applyUpdate(doc: RequiredDocument, change: RequirementUpdate): RequiredDocument {
  const next: RequiredDocument = { ...doc };
  for (const [k, v] of Object.entries(change) as [keyof RequirementUpdate, unknown][]) {
    if (v === undefined) continue;
    if (MANUAL_ONLY.includes(k) && !doc.added_manually) continue;
    (next as unknown as Record<string, unknown>)[k] = v;
  }
  return next;
}
