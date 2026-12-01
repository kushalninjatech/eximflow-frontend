/**
 * AI runs in mock mode. A run's outcome follows its approval live (approve → approved, undo → undone), so the
 * runs list, run detail and every record's activity feed agree with the Approvals queue.
 */
import { mockNotFound, mockPage } from "@/lib/api/core/mock";
import { allApprovals } from "@/lib/api/approvals/mock/state";
import type { Approval } from "@/lib/api/approvals/types";
import { personName } from "@/lib/api/autonomy/mock/actor";
import { DESK_NAMES } from "@/lib/api/autonomy/labels";
import type { ActivityEntry, ActivityPage, AiRun, AiRunDetail, AiRunPage, RunFilters, RunOutcome } from "../types";
import { runFixtures } from "./fixtures";

let runs: AiRunDetail[] = runFixtures();

export function resetAiRunsMock(): void {
  runs = runFixtures();
}

export function outcomeFromApproval(a: Pick<Approval, "status" | "decided_by_policy">): RunOutcome {
  switch (a.status) {
    case "pending":
      return "waiting";
    case "approved":
      return a.decided_by_policy ? "done_for_you" : "approved";
    case "edited_and_approved":
      return "edited";
    case "rejected":
      return "rejected";
    case "cancelled":
      return "undone";
    case "expired":
      return "expired";
  }
}

function live(): AiRunDetail[] {
  const byId = new Map(allApprovals().map((a) => [a.id, a]));
  return runs.map((r) => {
    const a = r.approval_id ? byId.get(r.approval_id) : undefined;
    return a ? { ...r, outcome: outcomeFromApproval(a) } : r;
  });
}

function summaryOf(r: AiRunDetail): AiRun {
  const run: Partial<AiRunDetail> = { ...r };
  delete run.steps;
  delete run.calls;
  delete run.tools;
  delete run.evidence;
  delete run.output_summary;
  return run as AiRun;
}

export function listRuns(f: RunFilters = {}, cursor?: string | null, limit?: number | null): AiRunPage {
  let rows = live();
  if (f.desk) rows = rows.filter((r) => r.desk === f.desk);
  if (f.job) rows = rows.filter((r) => r.job === f.job);
  if (f.outcome) rows = rows.filter((r) => r.outcome === f.outcome);
  if (f.status) rows = rows.filter((r) => r.status === f.status);
  if (f.mode) rows = rows.filter((r) => r.mode === f.mode);
  if (f.subject_type) rows = rows.filter((r) => r.subject?.type === f.subject_type);
  if (f.subject_id) rows = rows.filter((r) => r.subject?.id === f.subject_id || r.subject?.ref === f.subject_id);
  rows = [...rows].sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id));
  return mockPage(rows.map(summaryOf), { cursor, limit: limit ?? 50 });
}

export function getRun(id: string): AiRunDetail {
  return structuredClone(live().find((r) => r.id === id) ?? mockNotFound("AI run"));
}

const ACTIVITY_OUTCOME: Partial<Record<RunOutcome, ActivityEntry["outcome"]>> = {
  waiting: "pending",
  approved: "approved",
  edited: "edited",
  rejected: "rejected",
  undone: "undone",
  done_for_you: "sent",
};

/** A record's AI activity: what AI read, decided and proposed about it, and what happened. */
export function activityFor(subjectType: string, subjectId: string, cursor?: string | null, limit?: number | null): ActivityPage {
  const approvals = new Map(allApprovals().map((a) => [a.id, a]));
  const entries: ActivityEntry[] = live()
    .filter((r) => r.subject?.type === subjectType && (r.subject.id === subjectId || r.subject.ref === subjectId)) // record routes may use the reference (EXP-0418)
    .flatMap((r): ActivityEntry[] => {
      const a = r.approval_id ? approvals.get(r.approval_id) : undefined;
      const source = r.desk ? DESK_NAMES[r.desk] : r.job_label;
      const kind: ActivityEntry["kind"] = r.approval_id ? "proposed" : r.outcome === "wrote_data" ? "read" : r.job.endsWith("_desk") ? "decided" : r.job === "document_check" ? "checked" : "read";
      const out: ActivityEntry[] = [{
        id: `act-${r.id}`,
        at: r.created_at,
        kind,
        source,
        desk: r.desk,
        job: r.job,
        text: r.summary,
        outcome: ACTIVITY_OUTCOME[r.outcome] ?? null,
        by: a?.decided_by ? personName(a.decided_by) : null,
        confidence: r.confidence,
        run_id: r.id,
        approval_id: r.approval_id,
        evidence: r.evidence,
      }];
      if (a?.decided_by_policy && (a.status === "approved" || a.status === "cancelled")) {
        out.push({ id: `act-${r.id}-auto`, at: a.decided_at ?? r.created_at, kind: "acted", source, desk: r.desk, job: r.job, text: a.summary, outcome: a.status === "cancelled" ? "undone" : "sent", by: null, confidence: r.confidence, run_id: r.id, approval_id: a.id, evidence: [] });
      }
      return out;
    })
    .sort((x, y) => y.at.localeCompare(x.at));
  return mockPage(entries, { cursor, limit: limit ?? 50 });
}
