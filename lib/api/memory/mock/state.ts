/**
 * In-memory learned facts for mock mode. Enforces the API: only a proposed fact can be confirmed or rejected
 * (409 `not_proposed`), deciding needs master:write (403), notes are 1–1,000 characters (422). Deciding a fact
 * settles its `confirm_memory` approval, as the backend's settler does (approvals listen via `onMemoryDecided`).
 */
import { mockError, mockNotFound, mockPage } from "@/lib/api/core/mock";
import { emitMockStreamEvent } from "@/lib/api/stream/mock";
import { requirePermission } from "@/lib/api/autonomy/mock/actor";
import type { Memory, MemoryFilters, MemoryPage } from "../types";
import { memoryFixtures } from "./fixtures";

let items: Memory[] = memoryFixtures();
type Listener = (m: Memory, approved: boolean, note: string | null) => void;
const listeners = new Set<Listener>();

export function resetMemoryMock(): void {
  items = memoryFixtures();
}

export function onMemoryDecided(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function listMemory(filters: MemoryFilters = {}, cursor?: string | null, limit?: number | null): MemoryPage {
  let rows = items.filter((m) => !m.merged_into_id);
  if (filters.status) rows = rows.filter((m) => m.status === filters.status);
  if (filters.scope) rows = rows.filter((m) => m.scope === filters.scope);
  if (filters.scope_id) rows = rows.filter((m) => m.scope_id === filters.scope_id);
  if (filters.needs_review !== undefined && filters.needs_review !== null) rows = rows.filter((m) => m.needs_review === filters.needs_review);
  rows = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  return mockPage(rows, { cursor, limit: limit ?? 50 });
}

export function getMemory(id: string): Memory {
  return structuredClone(items.find((m) => m.id === id) ?? mockNotFound("Memory"));
}

function cleanNote(note: string | null | undefined): string | null {
  if (note === null || note === undefined) return null;
  const t = note.trim();
  if (!t || t.length > 1000) {
    const err = mockError(422, "Some fields need attention.", undefined, "Validation failed");
    err.problem.errors = [{ loc: ["body", "note"], msg: t ? "Keep the note under 1,000 characters." : "Write a note or leave it out." }];
    throw err;
  }
  return t;
}

export function decideMemory(id: string, approved: boolean, note?: string | null, opts: { silent?: boolean } = {}): Memory {
  const actor = requirePermission("master:write");
  const clean = cleanNote(note);
  const m = items.find((x) => x.id === id) ?? mockNotFound("Memory");
  if (m.status !== "proposed") throw mockError(409, "Only a suggested fact can be confirmed or rejected.", { code: "not_proposed", status: m.status }, "Conflict");
  const now = new Date().toISOString();
  m.status = approved ? "confirmed" : "rejected";
  m.decided_at = now;
  m.decision_note = clean;
  m.needs_review = false;
  if (approved) m.confirmed_at = now;
  m.version += 1;
  m.updated_at = now;
  void actor;
  emitMockStreamEvent({ type: approved ? "memory.confirmed" : "memory.rejected", subject_type: "memory" as never, subject_id: m.id, payload: { party_id: m.scope === "party" ? m.scope_id : null } });
  if (!opts.silent) listeners.forEach((fn) => fn(structuredClone(m), approved, clean));
  return structuredClone(m);
}
