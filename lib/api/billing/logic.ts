/** Billing (SET-16): usage meters and what the next invoice will add, in exact decimals. */
import { mul } from "@/lib/api/setup/decimal";
import type { BillingOverview } from "./api";

/** 0–100 (can exceed 100 when over the allowance). */
export function usagePct(used: number, included: number): number {
  return included ? Math.round((used / included) * 100) : 0;
}

/** warn from 80 %, block from 100 % (colour = meaning: attention, then over). */
export function usageTone(pct: number): "ok" | "warn" | "block" {
  return pct >= 100 ? "block" : pct >= 80 ? "warn" : "ok";
}

export function extraSeats(b: Pick<BillingOverview, "seats">): number {
  return Math.max(0, b.seats.used - b.seats.included);
}

/** Cost of seats above the plan's allowance this period. */
export function extraSeatCost(b: Pick<BillingOverview, "seats">): { amount: string; currency: string } {
  return { amount: mul(b.seats.price_per_extra.amount, String(extraSeats(b)), 2), currency: b.seats.price_per_extra.currency };
}

/** Days left in a trial (0 when ended or not trialing). */
export function trialDaysLeft(b: Pick<BillingOverview, "status" | "trial_ends_at">, now = Date.now()): number {
  if (b.status !== "trialing" || !b.trial_ends_at) return 0;
  return Math.max(0, Math.ceil((Date.parse(b.trial_ends_at) - now) / 86_400_000));
}

/** Can invite one more person without changing plan? */
export function seatAvailable(b: Pick<BillingOverview, "seats" | "plan">): boolean {
  return b.plan.code !== "starter" || b.seats.used < b.seats.included;
}
