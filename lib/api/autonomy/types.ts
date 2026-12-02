/**
 * Autonomy, earned autonomy, shadow mode and accuracy (plan §6.7–6.8, ADR 0026, ADR 0210 §5–6).
 *
 * Generated from openapi.json: policies (`PolicyRead`, `PolicyWrite`), suggestions (`AutonomySuggestionRead`).
 * Hand-written below (marked MOCK): the AG1 endpoints that are planned in backend `docs/plans/AI-agentic.md`
 * but not in openapi.json yet — `GET /automations/{key}/readiness`, `GET /ai/accuracy`,
 * `GET /ai/accuracy/{job}/samples`, `GET|PUT /ai/settings`, `POST /outbox/{id}/report-wrong`. Their field names
 * follow the plan; replace them with `Schema<…>` when `pnpm api:types` brings them in.
 */
import type { Schema } from "@/lib/api/core/typed";
import type { ActionType, AutomationKey, AutonomyLevel, DeskKey, FeatureMode, Gate, RecipientClass, RejectReasonCode } from "./catalogue";

export type PolicyRead = Schema<"PolicyRead">;
export type PolicyWrite = Schema<"PolicyWrite">;
export type PolicyConditions = Schema<"PolicyConditions">;
export type PolicyStats = Schema<"PolicyStats">;
export type AutonomySuggestion = Schema<"AutonomySuggestionRead">;
export type LevelSuggestion = Schema<"LevelSuggestionRead">;

/** MOCK (AG1.3): who last set a policy and whether it was demoted automatically after a critical error. */
export interface PolicyAgenticFields {
  updated_by?: string | null;
  updated_by_name?: string | null;
  demoted_at?: string | null;
  demoted_reason?: RejectReasonCode | "scan_blocked" | null;
  max_auto_per_day?: number | null;
}
export type Policy = PolicyRead & PolicyAgenticFields;

/* ------------------------------------------------------------------ readiness (MOCK) */

/** One rate with its sample size and Wilson interval (decimal strings). */
export interface MeasuredRate {
  value: string | null;
  n: number;
  lower: string | null;
  upper: string | null;
}

/** What a gate measured for one action × recipient class in this workspace. */
export interface GateEvidence {
  samples: number;
  /** Wilson 95% lower bound of approve-as-is / shadow match. */
  lower_bound: string | null;
  /** Critical errors in the last 200 items. */
  critical_errors: number;
  last_critical_at: string | null;
  /** pass^5 on the job's golden set. */
  golden_pass5: string | null;
}

export interface ReadinessExample {
  id: string;
  at: string;
  /** "Reminder to BlueWave Logistics: VGM for EXP-0418 due in 18 h". */
  summary: string;
  /** What happened: sent as is, edited, rejected, or (shadow) what the person did instead. */
  outcome: "approved" | "edited" | "rejected" | "shadow_match" | "shadow_miss";
  approval_id: string | null;
}

/** `GET /automations/{key}/readiness` row (AI-13), per action × recipient class. */
export interface ReadinessRow {
  action_type: ActionType;
  recipient_class: RecipientClass;
  level: AutonomyLevel;
  /** null: no gate, so it can never be raised (ADR 0210 §5.1). */
  gate: Gate | null;
  evidence: GateEvidence;
  volume_30d: number;
  approve_as_is: MeasuredRate;
  edit_rate: MeasuredRate;
  reject_rate: MeasuredRate;
  rejects_by_reason: Partial<Record<RejectReasonCode, number>>;
  undo_count: number;
  shadow_agreement: MeasuredRate;
  /** Share of the work the AI handled. */
  coverage: string | null;
  median_minutes_ai: number | null;
  median_minutes_person: number | null;
  cost_per_item_usd: string | null;
  examples: ReadinessExample[];
}

export interface AutomationReadiness {
  automation: AutomationKey;
  rows: ReadinessRow[];
  as_of: string;
}

/* ------------------------------------------------------------------ accuracy and shadow mode (MOCK) */

export type ShadowVerdict = "match" | "partial" | "miss" | "false_positive" | "no_human_action";
export type AccuracyMetric = "approve_as_is" | "shadow_match" | "precision_blocking" | "field_accuracy" | "coverage";
/** A job is an automation or a desk planner. */
export type JobKey = AutomationKey | `${DeskKey}_desk`;

export interface JobAccuracy {
  job: JobKey;
  job_label: string;
  mode: FeatureMode;
  metrics: Partial<Record<AccuracyMetric, MeasuredRate>>;
  verdicts: Partial<Record<ShadowVerdict, number>>;
  critical_errors: number;
  last_critical_at: string | null;
  shadow_started_at: string | null;
  /** Shadow mode is time-boxed per job (default 60 days). */
  shadow_ends_at: string | null;
  /** Points for the trend line: one per day, oldest first. */
  trend: { day: string; value: string | null; n: number }[];
}

/** `GET /ai/accuracy` */
export interface AccuracyOverview {
  window_days: number;
  as_of: string;
  jobs: JobAccuracy[];
}

/** `GET /ai/accuracy/{job}/samples`: what AI would have done next to what staff did. */
export interface ShadowSample {
  id: string;
  job: JobKey;
  at: string;
  subject_type: string | null;
  subject_id: string | null;
  subject_ref: string | null;
  ai_would: string;
  person_did: string | null;
  verdict: ShadowVerdict;
  critical_error: boolean;
  field_scores: { field: string; ai: string | null; person: string | null; match: boolean }[];
  ai_run_id: string | null;
  reviewed: boolean;
  /** A person's note after reviewing the disagreement. */
  review_note: string | null;
}

export interface ShadowSamplePage {
  items: ShadowSample[];
  next_cursor: string | null;
}

export interface SampleFilters {
  verdict?: ShadowVerdict | "disagreements";
  reviewed?: boolean;
}

/* ------------------------------------------------------------------ workspace AI settings (MOCK) */

/** `GET|PUT /ai/settings` (ADR 0210 §5.2–5.3). */
export interface AiWorkspaceSettings {
  /** Tenant-wide cap on automatic outward actions per day. */
  daily_auto_cap: number;
  /** A day above 3× the 30-day median holds further automatic items for a person. */
  anomaly_hold: boolean;
  /** "Told you" digest of automatic actions. */
  digest: "off" | "daily" | "twice_daily" | "weekly";
  /** Per desk case per month, USD. */
  desk_case_budget_usd: string;
  version: number;
  updated_at: string;
}

export type AiWorkspaceSettingsUpdate = Pick<AiWorkspaceSettings, "daily_auto_cap" | "anomaly_hold" | "digest" | "desk_case_budget_usd">;

/** `POST /outbox/{id}/report-wrong` — "this was wrong" on an automatic item. */
export interface ReportWrongInput {
  reason_code: RejectReasonCode;
  note?: string | null;
}

export interface ReportWrongResult {
  outbox_item_id: string;
  /** The policy was lowered to always ask (critical codes). */
  demoted: boolean;
  policy_id: string | null;
}
