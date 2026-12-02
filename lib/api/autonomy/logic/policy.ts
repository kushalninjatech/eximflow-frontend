/**
 * Approval routing and earned autonomy, mirrored from backend `app/core/autonomy.py` (pure, fails closed).
 * Screens use it to explain why something is waiting ("You asked to approve these yourself") and what a level
 * change would do; the mock adapters use it to route and to refuse exactly what the API refuses.
 */
import {
  CONDITION_KEYS,
  CRITICAL_REASON_CODES,
  DEFAULT_CONFIDENCE_THRESHOLD,
  DEFAULT_RAISE_AFTER,
  LEVEL_LADDER,
  NEVER_AUTOMATIC,
  SENSITIVE_RECIPIENT_CLASSES,
  type ActionType,
  type ApprovalRoute,
  type AutomationKey,
  type AutonomyLevel,
  type RecipientClass,
  type RejectReasonCode,
  type RouteReason,
} from "../catalogue";
import { compareDecimal, isDecimal } from "./decimal";
import type { PolicyStats } from "../types";

export interface ActionView {
  automation: AutomationKey;
  action_type: ActionType;
  channel?: string | null;
  party_id?: string | null;
  money?: { amount: string; currency: string } | null;
}

export interface RecipientView {
  recipient_class: RecipientClass;
  first_contact?: boolean;
}

export interface PolicyView {
  automation: AutomationKey;
  action_type: ActionType;
  recipient_class: RecipientClass;
  level: AutonomyLevel;
  confidence_threshold?: string | null;
  conditions?: Record<string, unknown>;
}

export interface RouteDecision {
  route: ApprovalRoute;
  reason: RouteReason;
}

const ask = (reason: RouteReason): RouteDecision => ({ route: "require_approval", reason });

export function levelIndex(level: AutonomyLevel): number {
  return LEVEL_LADDER.indexOf(level);
}

export function isMoreAutonomous(a: AutonomyLevel, b: AutonomyLevel): boolean {
  return levelIndex(a) > levelIndex(b);
}

/** The most permissive level among policies (an automation's headline level); always_ask when none. */
export function mostPermissive(levels: readonly AutonomyLevel[]): AutonomyLevel {
  return levels.reduce<AutonomyLevel>((best, l) => (isMoreAutonomous(l, best) ? l : best), "always_ask");
}

/** Whether a proposed action may run without a person. First match wins (backend order). */
export function decideRoute(action: ActionView, policy: PolicyView | null, confidence: string | null, riskFlags: readonly string[], recipient: RecipientView): RouteDecision {
  if (NEVER_AUTOMATIC.has(action.action_type)) return ask("never_automatic");
  if (recipient.first_contact) return ask("first_contact");
  if (SENSITIVE_RECIPIENT_CLASSES.has(recipient.recipient_class)) return ask("sensitive_recipient");
  if (riskFlags.length) return ask("risk_flags");
  if (!policy) return ask("no_policy");
  if (policy.automation !== action.automation || policy.action_type !== action.action_type || policy.recipient_class !== recipient.recipient_class) return ask("policy_mismatch");
  if (policy.level === "always_ask") return ask("always_ask");
  if (!conditionsMatch(policy.conditions ?? {}, action)) return ask("conditions_not_met");
  let threshold = policy.confidence_threshold ?? null;
  if (policy.level === "ask_if_unsure" && threshold === null) threshold = DEFAULT_CONFIDENCE_THRESHOLD;
  if (threshold !== null && (confidence === null || !isDecimal(confidence) || compareDecimal(confidence, threshold) < 0)) return ask("low_confidence");
  return { route: "auto_with_undo", reason: "policy_allows" };
}

function lowerSet(value: unknown): Set<string> | null {
  if (!Array.isArray(value) || !value.every((v) => typeof v === "string")) return null;
  return new Set(value.map((v: string) => v.toLowerCase()));
}

/** True only when every condition is understood and satisfied. Unknown keys fail closed. */
export function conditionsMatch(conditions: Record<string, unknown>, action: ActionView): boolean {
  if (Object.keys(conditions).some((k) => !CONDITION_KEYS.has(k))) return false;
  if ("channels" in conditions) {
    const channels = lowerSet(conditions.channels);
    if (!channels || !action.channel || !channels.has(action.channel.toLowerCase())) return false;
  }
  if ("party_ids" in conditions) {
    const parties = lowerSet(conditions.party_ids);
    if (!parties || !action.party_id || !parties.has(action.party_id.toLowerCase())) return false;
  }
  if ("max_amount" in conditions || "currency" in conditions) {
    const max = conditions.max_amount;
    const currency = conditions.currency;
    if (typeof max !== "string" || typeof currency !== "string" || !isDecimal(max)) return false;
    if (!action.money) return true; // no money involved: an amount cap is trivially met
    return action.money.currency === currency.toUpperCase() && compareDecimal(action.money.amount, max) <= 0;
  }
  return true;
}

/** Why a policy may not be stored at this level (null when it may). */
export function policyViolation(action: ActionType, recipientClass: RecipientClass, level: AutonomyLevel): Extract<RouteReason, "never_automatic" | "sensitive_recipient"> | null {
  if (level === "always_ask") return null;
  if (NEVER_AUTOMATIC.has(action)) return "never_automatic";
  if (SENSITIVE_RECIPIENT_CLASSES.has(recipientClass)) return "sensitive_recipient";
  return null;
}

/** Whether "Allow similar" is possible for an approval (owner/admin only; never for never-automatic or sensitive classes). */
export function allowSimilarRefusal(action: ActionType, recipientClass: RecipientClass | null, role: string): "role" | "never" | null {
  if (role !== "owner" && role !== "admin") return "role";
  return policyViolation(action, recipientClass ?? "other", "ask_if_unsure") ? "never" : null;
}

/** "Allow similar" raises the exact policy to at least ask_if_unsure; it never lowers a level. */
export function levelAfterAllowSimilar(current: AutonomyLevel): AutonomyLevel {
  return isMoreAutonomous(current, "ask_if_unsure") ? current : "ask_if_unsure";
}

/* ------------------------------------------------------------------ earned autonomy */

export type DecisionKind = "approve_as_is" | "edit" | "reject";

export function emptyStats(): PolicyStats {
  return { consecutive_approved_as_is: 0, approved_as_is_total: 0, edited_total: 0, rejected_total: 0, last_rejection_at: null, last_decision_at: null };
}

/** The stats after one human decision (backend record_decision). */
export function recordDecision(stats: PolicyStats, kind: DecisionKind, at: string): PolicyStats {
  switch (kind) {
    case "approve_as_is":
      return { ...stats, consecutive_approved_as_is: stats.consecutive_approved_as_is + 1, approved_as_is_total: stats.approved_as_is_total + 1, last_decision_at: at };
    case "edit":
      return { ...stats, consecutive_approved_as_is: 0, edited_total: stats.edited_total + 1, last_decision_at: at };
    case "reject":
      return { ...stats, consecutive_approved_as_is: 0, rejected_total: stats.rejected_total + 1, last_rejection_at: at, last_decision_at: at };
  }
}

export interface SuggestedLevel {
  direction: "raise" | "lower";
  to_level: AutonomyLevel;
}

/** A suggestion for a person to accept; nothing here changes a level by itself (backend suggest_level). */
export function suggestLevel(level: AutonomyLevel, stats: PolicyStats, action: ActionType, recipientClass: RecipientClass, raiseAfter = DEFAULT_RAISE_AFTER): SuggestedLevel | null {
  const i = levelIndex(level);
  const lastWasRejection = stats.last_rejection_at !== null && stats.last_rejection_at === stats.last_decision_at;
  if (lastWasRejection && i > 0) return { direction: "lower", to_level: LEVEL_LADDER[i - 1] };
  if (stats.consecutive_approved_as_is >= raiseAfter && i < LEVEL_LADDER.length - 1) {
    const target = LEVEL_LADDER[i + 1];
    if (policyViolation(action, recipientClass, target) === null) return { direction: "raise", to_level: target };
  }
  return null;
}

/** A critical error (or a scanner block on an automatic item) lowers the exact policy to always_ask at once. */
export function demotes(reason: RejectReasonCode | "scan_blocked" | null | undefined): boolean {
  return reason === "scan_blocked" || (!!reason && CRITICAL_REASON_CODES.has(reason));
}
