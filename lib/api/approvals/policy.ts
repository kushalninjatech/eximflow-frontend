import type { SessionUser } from "@/lib/auth/session";
import type { Approval, ApprovalFilter, RiskFlag } from "./types";

/** Backend brief §10: never automatic, whatever the policy. Order = which reason wins when several apply. */
const NEVER_AUTOMATIC: { flag: RiskFlag; reason: string }[] = [
  { flag: "money", reason: "Anything about money always asks you first." },
  { flag: "bank_details", reason: "Bank detail changes always ask you first." },
  { flag: "government_filing", reason: "Government filings always ask you first." },
  { flag: "first_contact", reason: "A first message to a new recipient always asks you first." },
];

export type Eligibility = { allowed: true } | { allowed: false; reason: string };

/**
 * Can this person turn on "Allow this from now on" for this approval?
 * Requires owner/admin and an action outside the never-automatic list.
 */
export function autonomyEligibility(a: Pick<Approval, "risk_flags" | "action_type">, role: SessionUser["role"]): Eligibility {
  const flags = new Set<RiskFlag>(a.risk_flags);
  if (a.action_type === "payment_reminder" || a.action_type === "book_freight") flags.add("money");
  if (a.action_type === "government_filing") flags.add("government_filing");
  if (a.action_type === "bank_detail_change") flags.add("bank_details");
  const hit = NEVER_AUTOMATIC.find((n) => flags.has(n.flag));
  if (hit) return { allowed: false, reason: hit.reason };
  if (role !== "owner" && role !== "admin") return { allowed: false, reason: "Only an owner or admin can let this run without asking." };
  return { allowed: true };
}

export const FILTERS: { key: ApprovalFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "deadline", label: "Deadline risk" },
  { key: "money", label: "Money" },
  { key: "decision", label: "Decisions" },
];

export function matchesFilter(a: Approval, f: ApprovalFilter): boolean {
  return f === "all" || a.filter === f;
}

/** The item to select after `id` leaves the queue: the next one in order, else the previous, else none. */
export function nextAfter(items: Approval[], id: string): string | null {
  const i = items.findIndex((a) => a.id === id);
  const rest = items.filter((a) => a.id !== id);
  if (rest.length === 0) return null;
  if (i < 0) return rest[0].id;
  return (rest[i] ?? rest[rest.length - 1]).id;
}
