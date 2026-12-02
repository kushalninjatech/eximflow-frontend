/**
 * AI activity and runs (plan §6.6): every record's AI activity feed, the runs list (filters by desk, job,
 * outcome) and the run detail (steps, tools, evidence, timings, cost). The backend records runs in `ai_runs` and
 * `llm_calls` (ADR 0015, `app/schemas/ai_run.py`) but publishes no endpoint for them yet, so these types follow
 * `AIRunRead` / `LLMCallRead` plus the agentic fields of ADR 0210, and are MOCK until openapi.json has them:
 *
 *   GET /ai/runs        ?desk&job&outcome&status&mode&subject_type&subject_id&cursor&limit   (MOCK)
 *   GET /ai/runs/{id}                                                                        (MOCK)
 *   GET /ai/activity    ?subject_type&subject_id&cursor&limit                                (MOCK)
 */
import type { AutomationKey, DeskKey } from "@/lib/api/autonomy/catalogue";

/** `ai_runs.status` (backend AIRunStatus). */
export type AiRunStatus = "running" | "succeeded" | "needs_review" | "deferred" | "failed";
export type ModelTier = "decide" | "fast" | "frontier";
/** What came of a run, for people: the approval's fate, or what it did. */
export type RunOutcome = "waiting" | "approved" | "edited" | "rejected" | "undone" | "expired" | "done_for_you" | "wrote_data" | "no_action" | "needs_review" | "failed" | "shadow";
/** A job: an automation, a desk planner, or a reader. */
export type RunJob = AutomationKey | `${DeskKey}_desk`;

export interface RunSubject {
  type: string;
  id: string;
  ref: string;
}

export interface AiRun {
  id: string;
  created_at: string;
  finished_at: string | null;
  job: RunJob;
  job_label: string;
  desk: DeskKey | null;
  /** "Read the draft BL and compared it with LC-26-0012". */
  summary: string;
  workflow: string;
  task: string;
  tier: ModelTier;
  status: AiRunStatus;
  outcome: RunOutcome;
  mode: "on" | "shadow";
  model: string | null;
  provider: string | null;
  prompt_id: string;
  prompt_version: string;
  attempts: number;
  subject: RunSubject | null;
  approval_id: string | null;
  desk_case_id: string | null;
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  /** Decimal string, USD. */
  cost_usd: string;
  latency_ms: number;
  /** 0..1 decimal string when the run produced a calibrated confidence. */
  confidence: string | null;
  reason: string | null;
  error: string | null;
  trace_id: string;
}

export type StepKind = "read" | "check" | "decide" | "tool" | "propose" | "write" | "wait";

export interface RunEvidence {
  source_label: string;
  document_id?: string;
  message_id?: string;
  page?: number;
  quote?: string;
}

export interface RunStep {
  id: string;
  kind: StepKind;
  /** "Read draft BL (2 pages)", "Compared 14 fields with LC-26-0012". */
  label: string;
  started_at: string;
  finished_at: string | null;
  status: "ok" | "warning" | "failed" | "skipped";
  /** Tool or reader name for tool steps ("lookup_party", "ocr"). */
  tool: string | null;
  detail: string | null;
  evidence: RunEvidence[];
}

/** One provider call (backend `LLMCallRead`, without request ids). */
export interface LlmCall {
  id: string;
  created_at: string;
  attempt: number;
  purpose: "primary" | "fallback" | "second_opinion" | "repair" | "judge";
  status: "succeeded" | "failed" | "refused" | "invalid";
  model: string;
  provider: string;
  input_tokens: number;
  cached_input_tokens: number;
  output_tokens: number;
  cost_usd: string;
  latency_ms: number;
  error: string | null;
}

export interface AiRunDetail extends AiRun {
  steps: RunStep[];
  calls: LlmCall[];
  /** Read-only tools it used, with counts. */
  tools: { name: string; count: number }[];
  evidence: RunEvidence[];
  /** What it produced, summarised for people (never raw prompts). */
  output_summary: string | null;
}

export interface AiRunPage {
  items: AiRun[];
  next_cursor: string | null;
}

export interface RunFilters {
  desk?: DeskKey | null;
  job?: RunJob | null;
  outcome?: RunOutcome | null;
  status?: AiRunStatus | null;
  mode?: "on" | "shadow" | null;
  subject_type?: string | null;
  subject_id?: string | null;
}

/** One line of a record's AI activity feed: what AI read, decided, proposed, and what happened. */
export interface ActivityEntry {
  id: string;
  at: string;
  kind: "read" | "checked" | "decided" | "proposed" | "drafted" | "acted";
  /** "Logistics desk", "Document check". */
  source: string;
  desk: DeskKey | null;
  job: RunJob;
  text: string;
  outcome: "pending" | "approved" | "edited" | "rejected" | "sent" | "undone" | null;
  /** Who decided ("Priya Nair"), or null for automatic. */
  by: string | null;
  confidence: string | null;
  run_id: string | null;
  approval_id: string | null;
  evidence: RunEvidence[];
}

export interface ActivityPage {
  items: ActivityEntry[];
  next_cursor: string | null;
}
