/**
 * Sanctions / denied-party screening log (PTY-10, P1). A person records what was checked, when and the result.
 * A potential match or a match needs a note; a match blocks new orders and payments with the party until a
 * later screening clears it. Screenings go stale after `RESCREEN_DAYS` (lists change).
 */
import type { PartyScreening, PartyScreeningCreate, ScreeningResult } from "../types";

export const RESCREEN_DAYS = 90;
const DAY = 86_400_000;

/** Common lists; packs and integrations add their own. Global, not tied to one country. */
export const SCREENING_LISTS = ["UN Security Council consolidated", "OFAC SDN", "EU consolidated financial sanctions", "UK OFSI consolidated", "US BIS Entity List", "US BIS Denied Persons"] as const;

export type ScreeningIssueCode = "lists_required" | "date_required" | "date_in_future" | "note_required";

export function validateScreening(input: Partial<PartyScreeningCreate>, now: number = Date.now()): { field: keyof PartyScreeningCreate; code: ScreeningIssueCode }[] {
  const issues: { field: keyof PartyScreeningCreate; code: ScreeningIssueCode }[] = [];
  if (!input.lists?.length) issues.push({ field: "lists", code: "lists_required" });
  if (!input.screened_at) issues.push({ field: "screened_at", code: "date_required" });
  else if (new Date(input.screened_at).getTime() > now + 60_000) issues.push({ field: "screened_at", code: "date_in_future" });
  if (input.result && input.result !== "clear" && !input.note?.trim()) issues.push({ field: "note", code: "note_required" });
  return issues;
}

export const SCREENING_ISSUE_TEXT: Record<ScreeningIssueCode, string> = {
  lists_required: "Choose the lists you checked.",
  date_required: "Enter when you checked.",
  date_in_future: "The check can't be in the future.",
  note_required: "Say what was found and why it is or isn't this party.",
};

export type ScreeningState = "never" | "clear" | "stale" | "potential_match" | "match";

export function latestScreening<T extends Pick<PartyScreening, "screened_at">>(list: readonly T[]): T | null {
  return [...list].sort((a, b) => b.screened_at.localeCompare(a.screened_at))[0] ?? null;
}

/** The party's screening state from its log: the latest check decides; a clear check older than 90 days is stale. */
export function screeningState(list: readonly Pick<PartyScreening, "screened_at" | "result">[], now: number = Date.now()): ScreeningState {
  const last = latestScreening(list);
  if (!last) return "never";
  if (last.result !== "clear") return last.result as Exclude<ScreeningResult, "clear">;
  return now - new Date(last.screened_at).getTime() > RESCREEN_DAYS * DAY ? "stale" : "clear";
}

/** A confirmed match blocks new orders and payments with the party. */
export function blocksTrade(state: ScreeningState): boolean {
  return state === "match";
}
