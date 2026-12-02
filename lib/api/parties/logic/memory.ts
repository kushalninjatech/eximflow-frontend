/**
 * Learned facts about a party (PTY-12, the AI twin of the record): AI-proposed facts are never used until a
 * person confirms them; only a `proposed` fact can be confirmed or rejected (409 `not_proposed` otherwise).
 */
import type { LearnedFact, MemoryStatus } from "../types";

export type FactRefusal = "not_proposed" | "no_permission";

export function decisionRefusal(fact: Pick<LearnedFact, "status">, actor: { permissions: readonly string[] }): FactRefusal | null {
  if (!actor.permissions.includes("master:write")) return "no_permission";
  if (fact.status !== "proposed") return "not_proposed";
  return null;
}

export const FACT_REFUSAL_TEXT: Record<FactRefusal, string> = {
  not_proposed: "Only a suggested fact can be confirmed or rejected.",
  no_permission: "Your role can't confirm or reject learned facts.",
};

/** "0.91" → 91 (whole percent, for "91% confident"). */
export function confidencePercent(confidence: string | number): number {
  const n = typeof confidence === "number" ? confidence : Number(confidence);
  if (!Number.isFinite(n)) return 0;
  return Math.round((n <= 1 ? n * 100 : n));
}

/** One piece of evidence: what the fact was learned from. Provenance entries are free-form objects from the backend. */
export interface FactEvidence {
  label: string;
  ref: string | null;
  subjectType: string | null;
  subjectId: string | null;
  at: string | null;
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v : null;
}

export function factEvidence(fact: Pick<LearnedFact, "provenance">): FactEvidence[] {
  return fact.provenance.map((p) => {
    const o = p as Record<string, unknown>;
    return {
      label: str(o.label) ?? str(o.summary) ?? str(o.source) ?? "Source",
      ref: str(o.ref),
      subjectType: str(o.subject_type),
      subjectId: str(o.subject_id),
      at: str(o.at) ?? str(o.created_at),
    };
  });
}

export interface FactView {
  id: string;
  text: string;
  kind: LearnedFact["kind"];
  status: MemoryStatus;
  confidence: number;
  source: LearnedFact["source"];
  evidence: FactEvidence[];
  needsReview: boolean;
  conflicts: number;
  /** Proposed facts expire if nobody decides by then. */
  reviewBy: string | null;
  decidedAt: string | null;
  decisionNote: string | null;
  /** The fact governs something (a document rule, a default) and is waiting on an approval. */
  approvalId: string | null;
}

export function toFactView(f: LearnedFact): FactView {
  return {
    id: f.id,
    text: f.text,
    kind: f.kind,
    status: f.status,
    confidence: confidencePercent(f.confidence),
    source: f.source,
    evidence: factEvidence(f),
    needsReview: f.needs_review,
    conflicts: f.conflicts_with_ids.length,
    reviewBy: f.status === "proposed" ? f.valid_to : null,
    decidedAt: f.decided_at,
    decisionNote: f.decision_note,
    approvalId: f.approval_id,
  };
}

const STATUS_ORDER: Record<MemoryStatus, number> = { proposed: 0, confirmed: 1, rejected: 2, expired: 3 };

/** Waiting for a decision first (conflicting and review-flagged on top, then most confident), then the rest by date. */
export function sortFacts(facts: readonly LearnedFact[]): LearnedFact[] {
  return [...facts].sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      b.conflicts_with_ids.length - a.conflicts_with_ids.length ||
      Number(b.needs_review) - Number(a.needs_review) ||
      confidencePercent(b.confidence) - confidencePercent(a.confidence) ||
      b.created_at.localeCompare(a.created_at),
  );
}

export function pendingCount(facts: readonly Pick<LearnedFact, "status">[]): number {
  return facts.filter((f) => f.status === "proposed").length;
}

/** The state a fact moves to (optimistic update). */
export function decided<T extends LearnedFact>(fact: T, decision: "confirm" | "reject", note: string | null, now = new Date().toISOString()): T {
  const confirmed = decision === "confirm";
  return { ...fact, status: confirmed ? "confirmed" : "rejected", decided_at: now, confirmed_at: confirmed ? now : fact.confirmed_at, decision_note: note, needs_review: false, version: fact.version + 1, updated_at: now };
}
