import { ApiError } from "@/lib/api/core/errors";
import type { ActionRule, Automation, AutonomyLevel, PolicyChange } from "./types";

export const LEVELS: AutonomyLevel[] = ["always_ask", "ask_if_unsure", "act_then_tell"];

export const LEVEL_LABEL: Record<AutonomyLevel, string> = {
  always_ask: "Always ask",
  ask_if_unsure: "Ask if unsure",
  act_then_tell: "Act, then tell me",
};

export const LEVEL_NOTE: Record<AutonomyLevel, string> = {
  always_ask: "Every action waits in Approvals.",
  ask_if_unsure: "Runs when the AI is confident; asks you when it is unsure or the stakes are high.",
  act_then_tell: "Runs on its own and logs it. Undo for 30 s on messages.",
};

/** The level an action actually runs at. Never-automatic actions always ask, whatever the policy. */
export function effectiveLevel(rule: ActionRule, automation: Pick<Automation, "level">): AutonomyLevel {
  if (rule.never_automatic) return "always_ask";
  return rule.level ?? automation.level;
}

function invalid(detail: string): never {
  throw new ApiError({ title: "Policy not allowed", status: 422, code: "policy_not_allowed", detail });
}

/**
 * Apply a `PUT /automations/{key}/policy` body to one automation and return the updated copy.
 * Mirrors the backend's rules so the mock (and optimistic updates) behave like the real thing.
 */
export function applyPolicy(automation: Automation, change: PolicyChange): Automation {
  const next: Automation = structuredClone(automation);

  if (change.paused !== undefined) {
    next.paused = change.paused;
  }

  if (change.action_type === undefined) {
    if (change.level === null) invalid("An automation needs a level.");
    if (change.level) next.level = change.level;
    if (change.dismiss_suggestion) invalid("Name the action type whose suggestion to dismiss.");
    return next;
  }

  const rule = next.rules.find((r) => r.action_type === change.action_type);
  if (!rule) throw new ApiError({ title: "Not found", status: 404, detail: `Action ${change.action_type} was not found` });

  if (change.dismiss_suggestion) {
    if (next.suggestion?.action_type === rule.action_type) next.suggestion = null;
    return next;
  }

  if (change.level !== undefined) {
    if (rule.never_automatic && change.level !== "always_ask" && change.level !== null) {
      invalid(`“${rule.label}” is never automatic. It always waits for a person.`);
    }
    rule.level = rule.never_automatic ? "always_ask" : change.level;
    if (next.suggestion?.action_type === rule.action_type) next.suggestion = null;
  }
  return next;
}
