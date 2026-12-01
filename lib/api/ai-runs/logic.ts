/**
 * Runs and activity logic (plan §6.6): view models for `AiActivityItem` (components/ai), the run timeline
 * (waterfall offsets), totals in exact decimals, outcome tones and filter options. Pure.
 */
import { DESK_JOBS, DESK_KEYS, type DeskKey } from "@/lib/api/autonomy/catalogue";
import { addDecimal } from "@/lib/api/autonomy/logic/decimal";
import type { ActivityEntry, AiRun, AiRunDetail, RunJob, RunOutcome, RunStep } from "./types";

export const RUN_OUTCOMES: readonly RunOutcome[] = ["waiting", "approved", "edited", "done_for_you", "rejected", "undone", "expired", "wrote_data", "no_action", "needs_review", "failed", "shadow"];

export function outcomeTone(o: RunOutcome): "ok" | "warn" | "block" | "neutral" | "ai" {
  switch (o) {
    case "approved":
    case "done_for_you":
    case "wrote_data":
      return "ok";
    case "waiting":
    case "needs_review":
    case "edited":
      return "warn";
    case "failed":
      return "block";
    case "shadow":
      return "ai";
    default:
      return "neutral";
  }
}

/** Props for `<AiActivityItem>` (components/ai), minus the React text node: `text` stays a string. */
export interface ActivityItemModel {
  id: string;
  kind: ActivityEntry["kind"];
  source: string;
  text: string;
  at: string;
  outcome?: NonNullable<ActivityEntry["outcome"]>;
  by?: string;
  confidence?: number;
  evidence?: ActivityEntry["evidence"];
  href?: string;
}

export function toActivityItem(e: ActivityEntry): ActivityItemModel {
  return {
    id: e.id,
    kind: e.kind,
    source: e.source,
    text: e.text,
    at: e.at,
    outcome: e.outcome ?? undefined,
    by: e.by ?? undefined,
    confidence: e.confidence ? Number(e.confidence) : undefined,
    evidence: e.evidence.length ? e.evidence : undefined,
    href: e.approval_id && e.outcome === "pending" ? `/approvals?id=${e.approval_id}` : e.run_id ? `/ai/activity/${e.run_id}` : undefined,
  };
}

export interface TimelineBar {
  step: RunStep;
  /** Offset from the run's start and width, as fractions of the whole run (0..1). */
  start: number;
  width: number;
  durationMs: number | null;
}

/** The run's steps as a waterfall. */
export function timeline(run: Pick<AiRunDetail, "created_at" | "finished_at" | "steps">, now = Date.now()): TimelineBar[] {
  const t0 = Date.parse(run.created_at);
  const end = run.finished_at ? Date.parse(run.finished_at) : now;
  const total = Math.max(1, end - t0);
  return run.steps.map((step) => {
    const s = Date.parse(step.started_at);
    const f = step.finished_at ? Date.parse(step.finished_at) : null;
    const d = f === null ? null : f - s;
    return { step, start: Math.max(0, (s - t0) / total), width: Math.max(0.01, ((f ?? end) - s) / total), durationMs: d };
  });
}

export interface RunTotals {
  count: number;
  costUsd: string;
  inputTokens: number;
  outputTokens: number;
  byOutcome: Partial<Record<RunOutcome, number>>;
  /** Share of input tokens served from the prompt cache, 0..1. */
  cacheShare: number;
}

export function runTotals(runs: readonly AiRun[]): RunTotals {
  const byOutcome: Partial<Record<RunOutcome, number>> = {};
  for (const r of runs) byOutcome[r.outcome] = (byOutcome[r.outcome] ?? 0) + 1;
  const input = runs.reduce((n, r) => n + r.input_tokens, 0);
  const cached = runs.reduce((n, r) => n + r.cached_input_tokens, 0);
  return {
    count: runs.length,
    costUsd: addDecimal(runs.map((r) => r.cost_usd), 6),
    inputTokens: input,
    outputTokens: runs.reduce((n, r) => n + r.output_tokens, 0),
    byOutcome,
    cacheShare: input ? cached / input : 0,
  };
}

/** Jobs to offer in the runs filter, optionally narrowed to one desk's jobs and planner. */
export function jobOptions(desk?: DeskKey | null): RunJob[] {
  if (desk) return [`${desk}_desk`, ...DESK_JOBS[desk]];
  return [...DESK_KEYS.map((d) => `${d}_desk` as const), ...new Set(DESK_KEYS.flatMap((d) => DESK_JOBS[d])), "purser"] as RunJob[];
}

/** Runs that need someone: waiting approvals, needs review, failed. */
export function needsAttention(r: Pick<AiRun, "outcome" | "status">): boolean {
  return r.outcome === "waiting" || r.outcome === "needs_review" || r.status === "failed" || r.status === "deferred";
}
