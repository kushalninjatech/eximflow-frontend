/**
 * Query keys for autonomy. Policies and proposals live under `["automations"]` (the operations' domain, so
 * `autonomy_policy.*`, `automation.*` and approval events refresh them); accuracy and settings under `["ai"]`
 * (refreshed by `ai_feature.*`).
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { AutomationKey } from "./catalogue";
import type { JobKey, SampleFilters } from "./types";

export const autonomyKeys = {
  automations: ["automations"] as const,
  /** `GET /automations` (the Automations page and the autonomy matrix). */
  automationList: () => ["automations", "list"] as const,
  suggestions: () => ["automations", "suggestions"] as const,
  readinessAll: () => ["automations", "readiness"] as const,
  readiness: (key: AutomationKey) => ["automations", "readiness", key] as const,
  accuracy: () => ["ai", "accuracy"] as const,
  samples: (job: JobKey, filters: SampleFilters = {}) => ["ai", "accuracy", "samples", job, filters] as const,
  settings: () => ["ai", "settings"] as const,
};

let registered = false;

/** Live updates: a policy change or a decision (which moves earned-autonomy stats) refreshes policies and proposals. */
export function registerAutonomyStream(): void {
  if (registered) return;
  registered = true;
  registerStreamInvalidation("autonomy_policy.", () => [autonomyKeys.automations]);
  registerStreamInvalidation("automation.demoted", () => [autonomyKeys.automations, autonomyKeys.accuracy()]);
  registerStreamInvalidation("approval.", () => [autonomyKeys.suggestions(), autonomyKeys.readinessAll()]);
  registerStreamInvalidation("shadow.", () => [autonomyKeys.accuracy()]);
}
