/** Query keys for runs and activity, under `["ai-runs"]`; approval and desk events refresh them. */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { RunFilters } from "./types";

export const aiRunsKeys = {
  all: ["ai-runs"] as const,
  list: (f: RunFilters) => ["ai-runs", "list", f] as const,
  detail: (id: string) => ["ai-runs", "detail", id] as const,
  activity: (subjectType: string, subjectId: string) => ["ai-runs", "activity", subjectType, subjectId] as const,
};

let registered = false;

export function registerAiRunsStream(): void {
  if (registered) return;
  registered = true;
  registerStreamInvalidation("desk.", () => [aiRunsKeys.all]);
  registerStreamInvalidation("ai_run.", () => [aiRunsKeys.all]);
  registerStreamInvalidation("approval.", (e) => [["ai-runs", "list"], ["ai-runs", "detail"], ...(e.payload?.subject_type && e.payload?.subject_id ? [aiRunsKeys.activity(String(e.payload.subject_type), String(e.payload.subject_id))] : [])]);
}
