/**
 * The autonomy interface (plan §6.7–6.8, AI-06 policies, AI-12 accuracy, AI-13 readiness): policy writes,
 * earned-autonomy proposals, gates, shadow-mode accuracy and the workspace's AI limits.
 */
import type { AutomationKey } from "./catalogue";
import type { CallOpts, PageOpts, WriteOpts } from "./shared";
import type {
  AccuracyOverview,
  AiWorkspaceSettings,
  AiWorkspaceSettingsUpdate,
  AutomationReadiness,
  AutonomySuggestion,
  JobKey,
  Policy,
  PolicyWrite,
  SampleFilters,
  ShadowSample,
  ShadowSamplePage,
} from "./types";

export interface AutonomyApi {
  /** `PUT /automations/{key}/policy` (put_policy): set one exact policy's level, threshold and conditions. */
  setPolicy(key: AutomationKey, body: PolicyWrite): Promise<Policy>;
  /** `GET /automations/suggestions` (list_autonomy_suggestions): earned-autonomy proposals, never applied on their own. */
  suggestions(opts?: CallOpts): Promise<AutonomySuggestion[]>;
  /** MOCK `GET /automations/{key}/readiness`: gate progress and evidence per action × recipient class. */
  readiness(key: AutomationKey, opts?: CallOpts): Promise<AutomationReadiness>;
  /** MOCK `GET /ai/accuracy`: per-job accuracy with intervals, shadow mode included. */
  accuracy(opts?: CallOpts): Promise<AccuracyOverview>;
  /** MOCK `GET /ai/accuracy/{job}/samples`: what AI would have done next to what staff did. */
  samples(job: JobKey, filters?: SampleFilters, opts?: PageOpts): Promise<ShadowSamplePage>;
  /** MOCK `POST /ai/accuracy/samples/{id}/review`: mark a disagreement reviewed, with a note. */
  reviewSample(id: string, note: string | null): Promise<ShadowSample>;
  /** MOCK `GET /ai/settings` */
  settings(opts?: CallOpts): Promise<AiWorkspaceSettings>;
  /** MOCK `PUT /ai/settings` (If-Match: the version you loaded). */
  saveSettings(body: AiWorkspaceSettingsUpdate, opts: WriteOpts): Promise<AiWorkspaceSettings>;
}
