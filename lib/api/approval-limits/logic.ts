/**
 * Approval limits (SET-08): per-role money limits (members without their own), the quotation margin floor and
 * the payment threshold above which only an owner approves. Comparisons are exact decimals in one currency;
 * a limit in another currency can't be compared without a rate, so the guard says so instead of guessing.
 */
import type { Schema } from "@/lib/api/core/typed";
import { cmp, isDecimal } from "@/lib/api/setup/decimal";
import type { Member } from "@/lib/api/members/logic";
import type { Role } from "@/lib/api/roles/logic";

export type ApprovalLimits = Schema<"ApprovalLimitsRead">;
export type ApprovalLimitsUpdate = Schema<"ApprovalLimitsUpdate">;
export type RoleLimit = Schema<"RoleLimitRead">;
export type Money = { amount: string; currency: string };

/** Roles that can carry a limit (owners approve without one). */
export const LIMITABLE_ROLES: readonly Exclude<Role, "owner">[] = ["admin", "sales", "operations", "purchasing", "finance", "viewer"];

/** The limit that applies to a member: their own, else their role's; owners have none (unlimited). */
export function effectiveLimit(member: Pick<Member, "role" | "approval_limit_amount" | "approval_limit_currency">, limits: Pick<ApprovalLimits, "role_limits"> | undefined): { limit: Money | null; source: "member" | "role" | "owner" | "none" } {
  if (member.role === "owner") return { limit: null, source: "owner" };
  if (member.approval_limit_amount && member.approval_limit_currency) return { limit: { amount: member.approval_limit_amount, currency: member.approval_limit_currency }, source: "member" };
  const r = limits?.role_limits.find((l) => l.role === member.role);
  return r ? { limit: { amount: r.amount, currency: r.currency }, source: "role" } : { limit: null, source: "none" };
}

export type ApprovalVerdict = { ok: true } | { ok: false; reason: "over_limit" | "owner_threshold" | "currency_mismatch" | "no_limit"; message: string };

/**
 * May this member approve `value` alone? Mirrors the server's guard for quotations and payments:
 * payments at or above the threshold need an owner; others need a limit at or above the value.
 */
export function canApproveAlone(member: Pick<Member, "role" | "approval_limit_amount" | "approval_limit_currency">, value: Money, limits: ApprovalLimits | undefined, kind: "payment" | "commitment" = "commitment"): ApprovalVerdict {
  if (member.role === "owner") return { ok: true };
  const t = limits?.payment_threshold;
  if (kind === "payment" && t && t.currency === value.currency && cmp(value.amount, t.amount) >= 0) {
    return { ok: false, reason: "owner_threshold", message: `Payments of ${t.amount} ${t.currency} or more need the owner's approval.` };
  }
  const { limit } = effectiveLimit(member, limits);
  if (!limit) return { ok: false, reason: "no_limit", message: "No approval limit is set for this person or their role." };
  if (limit.currency !== value.currency) return { ok: false, reason: "currency_mismatch", message: `The limit is in ${limit.currency}; this is in ${value.currency}.` };
  return cmp(value.amount, limit.amount) <= 0 ? { ok: true } : { ok: false, reason: "over_limit", message: `Above the ${limit.amount} ${limit.currency} limit.` };
}

/** Quotation margin check against the floor (QUO-07): null when fine or no floor. */
export function marginBelowFloor(marginPct: string, floorPct: string | null | undefined): string | null {
  if (!floorPct) return null;
  return cmp(marginPct, floorPct) < 0 ? `The margin of ${marginPct}% is below the workspace's floor of ${floorPct}%. Raise the price or ask an owner to lower the floor.` : null;
}

/** Form check (one limit per role, no owner, positive decimals, threshold with a currency). */
export function validateLimits(v: ApprovalLimitsUpdate): Record<string, string> {
  const e: Record<string, string> = {};
  const seen = new Set<string>();
  (v.role_limits ?? []).forEach((l, i) => {
    if (l.role === "owner") e[`role_limits.${i}.role`] = "Owners approve without a limit.";
    else if (seen.has(l.role)) e[`role_limits.${i}.role`] = `Set one limit per role (${l.role} appears twice).`;
    seen.add(l.role);
    if (!isDecimal(l.amount) || String(l.amount).trim().startsWith("-")) e[`role_limits.${i}.amount`] = "Enter an amount of zero or more.";
    if (!/^[A-Z]{3}$/.test(l.currency)) e[`role_limits.${i}.currency`] = "Choose a currency.";
  });
  if (v.margin_floor_pct != null && v.margin_floor_pct !== "") {
    if (!isDecimal(v.margin_floor_pct) || cmp(v.margin_floor_pct, 0) < 0 || cmp(v.margin_floor_pct, 100) >= 0) e.margin_floor_pct = "Enter a percentage from 0 to 99.99.";
  }
  if (v.payment_threshold) {
    if (!isDecimal(v.payment_threshold.amount) || cmp(v.payment_threshold.amount, 0) <= 0) e["payment_threshold.amount"] = "Enter an amount above zero.";
    if (!/^[A-Z]{3}$/.test(v.payment_threshold.currency)) e["payment_threshold.currency"] = "Choose a currency.";
  }
  return e;
}

/** The PUT body from what the screen shows (PUT replaces: omitted fields are cleared). */
export function toUpdate(limits: ApprovalLimits): ApprovalLimitsUpdate {
  return {
    role_limits: limits.role_limits.map((l) => ({ role: l.role, amount: l.amount, currency: l.currency })),
    margin_floor_pct: limits.margin_floor_pct,
    payment_threshold: limits.payment_threshold ? { ...limits.payment_threshold } : null,
  };
}
