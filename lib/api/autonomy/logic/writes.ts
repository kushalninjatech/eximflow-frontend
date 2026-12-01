/**
 * Building policy writes. `PUT /automations/{key}/policy` replaces the whole policy, so a level change must carry
 * the existing threshold and conditions or they are cleared.
 */
import type { Schema } from "@/lib/api/core/typed";
import { CONDITION_KEYS, type AutonomyLevel } from "../catalogue";
import { mostPermissive } from "./policy";
import type { Policy, PolicyConditions, PolicyRead, PolicyWrite } from "../types";
import { LEVEL_LABELS } from "../labels";

type AutomationRead = Schema<"AutomationRead">;

/** The known condition keys of a policy as the write schema takes them (unknown keys dropped). */
export function conditionsOf(policy: Pick<PolicyRead, "conditions">): PolicyConditions {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(policy.conditions ?? {})) if (CONDITION_KEYS.has(k) && v !== null && v !== undefined) out[k] = v;
  return out as PolicyConditions;
}

/** The write that keeps everything about `policy` except what `patch` changes. */
export function toPolicyWrite(policy: Pick<PolicyRead, "action_type" | "recipient_class" | "level" | "confidence_threshold" | "conditions">, patch: Partial<Pick<PolicyWrite, "level" | "confidence_threshold" | "conditions">> = {}): PolicyWrite {
  return {
    action_type: policy.action_type,
    recipient_class: policy.recipient_class,
    level: patch.level ?? policy.level,
    confidence_threshold: patch.confidence_threshold !== undefined ? patch.confidence_threshold : policy.confidence_threshold,
    conditions: patch.conditions ?? conditionsOf(policy),
  };
}

/**
 * The automations list with one policy's level changed (optimistic update): the policy row, and the automation's
 * headline level (the most permissive of its policies).
 */
export function withPolicyLevel(list: readonly AutomationRead[], policyId: string, level: AutonomyLevel): AutomationRead[] {
  return list.map((a) => {
    if (!a.policies.some((p) => p.id === policyId)) return a;
    const policies = a.policies.map((p) => (p.id === policyId ? ({ ...p, level, level_label: LEVEL_LABELS[level], suggestion: null } as Policy) : p));
    const headline = mostPermissive(policies.map((p) => p.level));
    return { ...a, policies, level: headline, level_label: LEVEL_LABELS[headline] };
  });
}

/** Find a policy by id across automations. */
export function findPolicy(list: readonly AutomationRead[] | undefined, policyId: string): Policy | null {
  for (const a of list ?? []) {
    const p = a.policies.find((x) => x.id === policyId);
    if (p) return p as Policy;
  }
  return null;
}
