/**
 * AI admin: skills and evals (contract), AI switches (contract, via lib/api/me) and the usage/cost meter
 * (backend ADR 0210 §9; not in openapi.json yet, so its shapes are written here and marked).
 */
import type { Schema } from "@/lib/api/core/typed";

export type SkillRead = Schema<"SkillRead">;
export type SkillDetail = Schema<"SkillDetail">;
export type SkillCreate = Schema<"SkillCreate">;
export type SkillVersionCreate = Schema<"SkillVersionCreate">;
export type SkillVersionRead = Schema<"SkillVersionRead">;
export type SkillExample = Schema<"SkillExample">;
export type SkillStatus = Schema<"SkillStatus">;
export type SkillEvalStatus = Schema<"SkillEvalStatus">;
export type AiFeatureRead = Schema<"AIFeatureRead">;
export type AiFeaturesRead = Schema<"AIFeaturesRead">;

/** `SkillVersionRead.eval_result` (backend `EvalResult`; typed as a free object in the contract). */
export interface EvalResult {
  suite: string;
  content_hash: string;
  passed: boolean;
  /** 0..1 */
  score: number;
  cases: { name: string; passed: boolean; detail: string }[];
}

/** Where a version stands against its eval gate (ADR 0062). */
export type VersionGate = "active" | "ready" | "needs_eval" | "failed" | "stale" | "retired";

/* ---------------------------------------------------------------- usage and cost (MOCK shapes) */

/** The nine meters (ADR 0210 §9). */
export type UsageMeter =
  | "document_pages_read"
  | "messages_analysed"
  | "ai_drafts"
  | "autonomous_actions"
  | "assistant_questions"
  | "voice_minutes"
  | "ai_managed_records"
  | "external_agent_calls"
  | "tracked_containers";

export type UsageUnit = "page" | "message" | "draft" | "action" | "question" | "minute" | "record_month" | "call" | "container_month";

/** What happens at 100% of an allowance. */
export type AllowanceBehaviour = "pause" | "continue";

// MOCK: GET /ai/usage not in openapi.json — shape from ADR 0210 §9 (ai_usage_monthly + allowances)
export interface UsageMeterRead {
  meter: UsageMeter;
  unit: UsageUnit;
  /** NUMERIC(18,4) as a decimal string. */
  quantity: string;
  /** From the plan; null = unlimited. */
  allowance: string | null;
  /** Internal model cost in USD (owners only; null when hidden for the role). */
  cost_usd: string | null;
  /** Quantity per day of the month so far (decimal strings), oldest first. */
  daily: string[];
}

export interface UsageRead {
  /** "2026-12" */
  month: string;
  /** First and last day of the period (ISO dates) and how many days have passed. */
  period_start: string;
  period_end: string;
  days_elapsed: number;
  behaviour: AllowanceBehaviour;
  /** Tenant daily AI budget in USD (ADR 0013); null when not set. */
  daily_budget_usd: string | null;
  spent_today_usd: string | null;
  /** True when allowances paused AI (`allowance_exhausted`). */
  paused: boolean;
  meters: UsageMeterRead[];
  /** Never billable (shadow runs, evals, regulatory watch), shown for transparency. */
  not_billed: { label: string; quantity: string; unit: UsageUnit }[];
}

// MOCK: PUT /ai/usage/settings not in openapi.json
export interface UsageSettingsUpdate {
  behaviour?: AllowanceBehaviour;
  daily_budget_usd?: string | null;
}

/** One meter as the usage page shows it. */
export interface MeterView {
  meter: UsageMeter;
  unit: UsageUnit;
  quantity: string;
  allowance: string | null;
  /** Percentage of the allowance used (1 decimal), null when unlimited. */
  pct: string | null;
  tone: "neutral" | "warn" | "block";
  /** Linear projection to the end of the month (same unit, 1 decimal for minutes, else whole). */
  projected: string;
  /** Counts each record once a month (record_month, container_month): no daily flow, no projection. */
  distinct: boolean;
  /** Projection crosses the allowance. */
  projectedOver: boolean;
  /** Units beyond the allowance (billed as overage when behaviour = continue). */
  overage: string;
  costUsd: string | null;
}
