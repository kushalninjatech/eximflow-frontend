/**
 * Query keys for approvals, under `["approvals"]` (the operations' domain and the stream's `approval.*` default).
 * The legacy screens' keys (`["approvals", "pending"]`, `["approvals", "detail", id]`) sit under the same prefix.
 */
import { registerStreamAttention, registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { ApprovalFilters } from "./types";

export const approvalsKeys = {
  all: ["approvals"] as const,
  queues: () => ["approvals", "queue"] as const,
  queue: (filters: ApprovalFilters) => ["approvals", "queue", filters] as const,
  detail: (id: string) => ["approvals", "detail", id] as const,
  forSubject: (subjectType: string, subjectId: string) => ["approvals", "subject", subjectType, subjectId] as const,
  limits: () => ["settings", "approval-limits"] as const,
};

let registered = false;

/** Live updates: decisions also move desk plans, runs and automation stats; a new approval gets attention. */
export function registerApprovalsStream(): void {
  if (registered) return;
  registered = true;
  registerStreamInvalidation("approval.", () => [["desks"], ["ai-runs"], ["automations"]]);
  registerStreamAttention("approval.created", () => ({ text: "New approval waiting for you", href: "/approvals" }));
}
