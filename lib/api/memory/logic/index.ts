/**
 * Memory review (AI-07, plan §6.10): grouping facts for review, conflicts, confidence and provenance for display,
 * and the guard on who may decide. Pure.
 */
import { compareDecimal, isDecimal, ratioToPercent } from "@/lib/api/autonomy/logic/decimal";
import type { Memory, MemoryFilters, MemoryScope, MemoryStatus, ProvenanceEntry } from "../types";

/** Facts below this confidence show "Check this" (warn tone). */
export const LOW_MEMORY_CONFIDENCE = "0.75";

export const SCOPE_ORDER: readonly MemoryScope[] = ["party", "product", "lane", "tenant", "user"];

/** A person may confirm or reject only a proposed fact, and only with master:write. */
export function canDecide(m: Pick<Memory, "status">, permissions: readonly string[]): boolean {
  return m.status === "proposed" && permissions.includes("master:write");
}

export function confidencePercent(m: Pick<Memory, "confidence">): number | null {
  return ratioToPercent(m.confidence);
}

export function isLowConfidence(m: Pick<Memory, "confidence">): boolean {
  return isDecimal(m.confidence) && compareDecimal(m.confidence, LOW_MEMORY_CONFIDENCE) < 0;
}

export function provenanceOf(m: Pick<Memory, "provenance">): ProvenanceEntry[] {
  return (m.provenance ?? []).flatMap((p) => {
    const kind = typeof p.kind === "string" ? p.kind : null;
    const ref = typeof p.ref === "string" ? p.ref : null;
    const summary = typeof p.summary === "string" ? p.summary : null;
    if (!kind || !ref || !summary) return [];
    return [{ kind, ref, summary, at: typeof p.at === "string" ? p.at : null }];
  });
}

export function isExpired(m: Pick<Memory, "status" | "valid_to">, now = Date.now()): boolean {
  return m.status === "expired" || (!!m.valid_to && Date.parse(m.valid_to) <= now);
}

/** Still valid, but not for long (shown as "Valid until 12 Feb"). */
export function expiresSoon(m: Pick<Memory, "status" | "valid_to">, now = Date.now(), days = 14): boolean {
  if (!m.valid_to || isExpired(m, now)) return false;
  return Date.parse(m.valid_to) - now <= days * 86_400_000;
}

export function hasConflict(m: Pick<Memory, "conflicts_with_ids">): boolean {
  return (m.conflicts_with_ids ?? []).length > 0;
}

/** Review order inside a group: needs review, then conflicts, then least confident, then newest. */
export function reviewOrder(a: Memory, b: Memory): number {
  return (
    Number(b.needs_review) - Number(a.needs_review) ||
    Number(hasConflict(b)) - Number(hasConflict(a)) ||
    compareDecimal(isDecimal(a.confidence) ? a.confidence : "0", isDecimal(b.confidence) ? b.confidence : "0") ||
    b.created_at.localeCompare(a.created_at)
  );
}

export interface MemoryGroup {
  scope: MemoryScope;
  /** scope_id or scope_key; null for the workspace. */
  key: string | null;
  label: string | null;
  items: Memory[];
  waiting: number;
}

/** Group facts by what they are about (party, product, lane, workspace, person), groups in SCOPE_ORDER. */
export function groupForReview(items: readonly Memory[]): MemoryGroup[] {
  const groups = new Map<string, MemoryGroup>();
  for (const m of items) {
    const key = m.scope_id ?? m.scope_key ?? null;
    const id = `${m.scope}:${key ?? ""}`;
    let g = groups.get(id);
    if (!g) groups.set(id, (g = { scope: m.scope, key, label: m.scope_label ?? m.scope_key ?? null, items: [], waiting: 0 }));
    g.items.push(m);
    if (m.status === "proposed") g.waiting++;
  }
  return [...groups.values()]
    .map((g) => ({ ...g, items: [...g.items].sort(reviewOrder) }))
    .sort((a, b) => SCOPE_ORDER.indexOf(a.scope) - SCOPE_ORDER.indexOf(b.scope) || b.waiting - a.waiting || (a.label ?? "").localeCompare(b.label ?? ""));
}

/** The facts a conflicting fact disagrees with, from a loaded list. */
export function conflictsOf(m: Memory, all: readonly Memory[]): Memory[] {
  const ids = new Set(m.conflicts_with_ids ?? []);
  return all.filter((x) => ids.has(x.id));
}

/** Whether a list query would still include a fact after it changes status (for optimistic updates). */
export function stillMatches(m: Pick<Memory, "status" | "needs_review" | "scope" | "scope_id">, f: MemoryFilters): boolean {
  if (f.status && m.status !== f.status) return false;
  if (f.needs_review !== undefined && f.needs_review !== null && m.needs_review !== f.needs_review) return false;
  if (f.scope && m.scope !== f.scope) return false;
  if (f.scope_id && m.scope_id !== f.scope_id) return false;
  return true;
}

/** The fact as it will read once decided (optimistic). */
export function decided(m: Memory, approved: boolean, note: string | null, at = new Date().toISOString()): Memory {
  const status: MemoryStatus = approved ? "confirmed" : "rejected";
  return { ...m, status, needs_review: false, decided_at: at, decision_note: note, confirmed_at: approved ? at : m.confirmed_at };
}
