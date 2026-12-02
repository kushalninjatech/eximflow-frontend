/**
 * Mock adapter for regulatory watch (not in the contract yet). Rules from ADR 0210 §10: AI never edits a pack;
 * a person with settings access approves, only when every quote was found verbatim in its source and — if the
 * second model disagreed — with a note saying why. Approving applies the change at its effective date (now if it
 * is already in force); rejecting needs a reason; decided or superseded proposals can't be decided again.
 */
import { createMockStore, mockPage, mockResponse } from "@/lib/api/core/mock";
import { emitMockStreamEvent } from "@/lib/api/stream/mock";
import { conflict, mockActor, requirePermission, validationError } from "@/lib/api/ai-admin/mock-gates";
import { proposalsFixture, sourcesFixture } from "./fixtures";
import { approveBlocker, countByStatus, rejectProblem, statusAfterApproval } from "./logic";
import type { ApproveBody, PackChangeProposal, ProposalPage, ProposalQuery, RegSource } from "./types";

type Row = PackChangeProposal & { archived_at?: null };
const store = createMockStore<Row>(proposalsFixture, { idPrefix: "pcp", label: "Pack update" });

export function resetRegulatoryWatchMock(): void {
  store.reset();
}

function emit(p: PackChangeProposal, type: string): void {
  emitMockStreamEvent({ type, subject_type: "pack_update", subject_id: p.id, payload: { pack: p.pack, status: p.status } });
}

const ORDER: Record<PackChangeProposal["status"], number> = { proposed: 0, approved: 1, applied: 2, rejected: 3, superseded: 4 };

export const regulatoryWatchMock = {
  async list(q: ProposalQuery = {}): Promise<ProposalPage> {
    requirePermission("tenant:read");
    const inPack = store.list({ filter: (p) => !q.pack || p.pack === q.pack.toUpperCase() });
    const items = inPack
      .filter((p) => !q.status || p.status === q.status)
      .sort((a, b) => ORDER[a.status] - ORDER[b.status] || Date.parse(b.detected_at) - Date.parse(a.detected_at));
    return mockResponse({ ...mockPage(items, { cursor: q.cursor, limit: q.limit }), counts: countByStatus(inPack) });
  },

  async get(id: string): Promise<PackChangeProposal> {
    requirePermission("tenant:read");
    return mockResponse(store.get(id));
  },

  async approve(id: string, body: ApproveBody = {}, ifMatch?: string): Promise<PackChangeProposal> {
    requirePermission("settings:manage");
    const p = store.get(id);
    const blocker = approveBlocker(p, true, body.override_note);
    if (blocker === "decided") throw conflict("already_decided", "This update was already decided.");
    if (blocker === "superseded") throw conflict("superseded", "A newer proposal replaces this one.", { superseded_by: p.superseded_by });
    if (blocker === "no_sources" || blocker === "quote_unverified") throw conflict("quote_unverified", "A quote couldn't be found in its source. It can't be applied until the source is checked.");
    if (blocker === "override_note") throw validationError({ override_note: "The second reading disagrees. Say why you accept this one." });
    if ((body.override_note ?? "").length > 1000) throw validationError({ override_note: "Keep the note under 1,000 characters." });
    const actor = mockActor();
    const next = store.update(id, { status: statusAfterApproval(p), decided_by: { id: actor.userId, name: actor.name }, decided_at: new Date().toISOString(), decision_note: body.override_note?.trim() || null }, ifMatch);
    emit(next, next.status === "applied" ? "pack_update.applied" : "pack_update.approved");
    return mockResponse(next);
  },

  async reject(id: string, reason: string, ifMatch?: string): Promise<PackChangeProposal> {
    requirePermission("settings:manage");
    const problem = rejectProblem(reason);
    if (problem === "empty") throw validationError({ reason: "Say why, so the next reading improves." });
    if (problem === "tooLong") throw validationError({ reason: "Keep the reason under 500 characters." });
    const p = store.get(id);
    if (p.status === "superseded") throw conflict("superseded", "A newer proposal replaces this one.", { superseded_by: p.superseded_by });
    if (p.status !== "proposed") throw conflict("already_decided", "This update was already decided.");
    const actor = mockActor();
    const next = store.update(id, { status: "rejected", decided_by: { id: actor.userId, name: actor.name }, decided_at: new Date().toISOString(), decision_note: reason.trim() }, ifMatch);
    emit(next, "pack_update.rejected");
    return mockResponse(next);
  },

  async sources(pack?: string | null): Promise<RegSource[]> {
    requirePermission("tenant:read");
    return mockResponse(sourcesFixture().filter((s) => !pack || s.pack === pack.toUpperCase()));
  },
};
