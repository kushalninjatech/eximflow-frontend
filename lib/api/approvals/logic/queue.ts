/**
 * The "Waiting for you" queue (plan §6.4): urgency, ordering, grouping by desk or urgency, the API's tabs, and
 * J/K navigation. Pure; `now` is passed in so countdowns stay testable.
 */
import { ACTION_SPECS, DEADLINE_RISK_HOURS, DESK_KEYS, deskOf, type ApprovalTab, type DeskKey } from "@/lib/api/autonomy/catalogue";
import type { Approval, TabCounts } from "../types";

const HOUR = 3_600_000;

export const URGENCIES = ["expired", "now", "today", "soon", "later", "none"] as const;
export type Urgency = (typeof URGENCIES)[number];

/** expired · now (≤ 6 h) · today (≤ 24 h, the API's "Deadline risk") · soon (≤ 48 h) · later · none (no expiry). */
export function urgencyOf(a: Pick<Approval, "expires_at">, now: number): Urgency {
  if (!a.expires_at) return "none";
  const left = Date.parse(a.expires_at) - now;
  if (left <= 0) return "expired";
  if (left <= 6 * HOUR) return "now";
  if (left <= DEADLINE_RISK_HOURS * HOUR) return "today";
  if (left <= 48 * HOUR) return "soon";
  return "later";
}

export function urgencyTone(u: Urgency): "block" | "warn" | "neutral" {
  return u === "expired" || u === "now" ? "block" : u === "today" || u === "soon" ? "warn" : "neutral";
}

/** Most urgent first; then the earliest expiry; then the newest. */
export function compareQueue(a: Approval, b: Approval, now: number): number {
  const ua = URGENCIES.indexOf(urgencyOf(a, now));
  const ub = URGENCIES.indexOf(urgencyOf(b, now));
  if (ua !== ub) return ua - ub;
  if (a.expires_at && b.expires_at && a.expires_at !== b.expires_at) return a.expires_at.localeCompare(b.expires_at);
  return b.created_at.localeCompare(a.created_at);
}

export function sortQueue(items: readonly Approval[], now: number): Approval[] {
  return [...items].sort((a, b) => compareQueue(a, b, now));
}

export type QueueGroupBy = "desk" | "urgency";
/** "other": Purser drafts and smart-inbox replies that aren't about a desk's record. */
export type DeskGroupKey = DeskKey | "other";

export interface QueueGroup<K extends string = string> {
  key: K;
  items: Approval[];
  /** Most urgent item's urgency (the group header's dot). */
  urgency: Urgency;
}

export function deskGroupOf(a: Approval): DeskGroupKey {
  return deskOf({ desk: a.desk, automation: a.automation, subject_type: a.subject_type, action_type: a.action_type }) ?? "other";
}

/** Groups in a fixed order (desks as ADR 0210 lists them, or most urgent first); empty groups dropped. */
export function groupQueue(items: readonly Approval[], by: QueueGroupBy, now: number): QueueGroup[] {
  const sorted = sortQueue(items, now);
  const order: readonly string[] = by === "desk" ? [...DESK_KEYS, "other"] : URGENCIES;
  const keyOf = (a: Approval): string => (by === "desk" ? deskGroupOf(a) : urgencyOf(a, now));
  return order
    .map((key) => {
      const own = sorted.filter((a) => keyOf(a) === key);
      return { key, items: own, urgency: own.length ? urgencyOf(own[0], now) : ("none" as Urgency) };
    })
    .filter((g) => g.items.length > 0);
}

/** Client mirror of the API's tab filter (backend `_tab_filter`), for optimistic counts. */
export function matchesTab(a: Pick<Approval, "expires_at" | "money" | "action_type">, tab: ApprovalTab, now: number): boolean {
  switch (tab) {
    case "deadline_risk":
      return !!a.expires_at && Date.parse(a.expires_at) <= now + DEADLINE_RISK_HOURS * HOUR;
    case "money":
      return !!a.money;
    case "decisions":
      return ACTION_SPECS[a.action_type].isDecision;
    default:
      return true;
  }
}

export function countTabs(items: readonly Approval[], now: number): TabCounts {
  return {
    all: items.length,
    deadline_risk: items.filter((a) => matchesTab(a, "deadline_risk", now)).length,
    money: items.filter((a) => matchesTab(a, "money", now)).length,
    decisions: items.filter((a) => matchesTab(a, "decisions", now)).length,
  };
}

/** Counts after one item leaves the queue (optimistic approve/reject). */
export function countsWithout(counts: TabCounts, a: Approval, now: number): TabCounts {
  const dec = (n: number, hit: boolean) => (hit ? Math.max(0, n - 1) : n);
  return {
    all: dec(counts.all, true),
    deadline_risk: dec(counts.deadline_risk, matchesTab(a, "deadline_risk", now)),
    money: dec(counts.money, matchesTab(a, "money", now)),
    decisions: dec(counts.decisions, matchesTab(a, "decisions", now)),
  };
}

/** J/K: the id after (or before) `id` in the visible order; wraps at neither end. */
export function stepSelection(ids: readonly string[], id: string | null, dir: 1 | -1): string | null {
  if (!ids.length) return null;
  if (!id) return dir === 1 ? ids[0] : ids[ids.length - 1];
  const i = ids.indexOf(id);
  if (i < 0) return ids[0];
  return ids[Math.min(ids.length - 1, Math.max(0, i + dir))];
}

/** After an item leaves the queue, select the next one (or the previous at the end). */
export function nextAfterRemoval(ids: readonly string[], removed: string): string | null {
  const i = ids.indexOf(removed);
  if (i < 0) return ids[0] ?? null;
  const rest = ids.filter((x) => x !== removed);
  return rest[Math.min(i, rest.length - 1)] ?? null;
}

/** Search across what a person sees on the card. */
export function matchesSearch(a: Approval, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [a.summary, a.action_label, a.automation_name, a.recipient.party_name, a.subject_ref, ...a.recipient.contacts.map((c) => c.name)]
    .filter(Boolean)
    .some((s) => String(s).toLowerCase().includes(needle));
}
