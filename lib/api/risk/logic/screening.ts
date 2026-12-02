/**
 * Screening rules the screens need (SCR-01, and the hold banners elsewhere), mirroring ADR 0235:
 * - a screening with an undecided match holds the party's order confirmation and document finalisation
 *   (409 `screening_unresolved`) until an owner or finance person clears or confirms each match with a reason;
 * - a decision needs a reason a reviewer can read later (≥ 10 characters) and is final (a new screening reopens);
 * - nothing is ever auto-rejected or reported; a confirmed match is the person's call on what to do with the trade.
 */
import type { Tone } from "@/lib/api/core/types";
import type { MatchDecide, MatchStatus, MatchType, Screening, ScreeningList, ScreeningListCode, ScreeningMatch, ScreeningStatus } from "../types";

/** DECISION_REASON_MIN in app/core/screening_constants.py. */
export const DECISION_REASON_MIN = 10;

export const LIST_CODES: readonly ScreeningListCode[] = ["us_csl", "uk_sl", "un_sc", "eu_fsf", "ca_sema", "au_dfat", "ch_seco"];

export type DecideIssueCode = "decision_required" | "reason_too_short" | "already_decided";

export function validateDecision(match: Pick<ScreeningMatch, "status">, input: Partial<MatchDecide>): { field: string; code: DecideIssueCode }[] {
  const out: { field: string; code: DecideIssueCode }[] = [];
  if (match.status !== "pending") out.push({ field: "decision", code: "already_decided" });
  if (input.decision !== "cleared" && input.decision !== "confirmed") out.push({ field: "decision", code: "decision_required" });
  if ((input.reason ?? "").trim().length < DECISION_REASON_MIN) out.push({ field: "reason", code: "reason_too_short" });
  return out;
}

export const DECIDE_ISSUE_TEXT: Record<DecideIssueCode, string> = {
  decision_required: "Choose whether this is the listed party.",
  reason_too_short: `Say why in at least ${DECISION_REASON_MIN} characters, so a reviewer can follow it later.`,
  already_decided: "Someone already decided this match.",
};

/** Colour = meaning: an undecided exact/strong hit blocks, a possible one warns, a cleared one is fine. */
export function matchTone(m: Pick<ScreeningMatch, "status" | "match_type">): Tone {
  if (m.status === "cleared") return "ok";
  if (m.status === "confirmed") return "block";
  return m.match_type === "possible" ? "warn" : "block";
}

export function screeningTone(s: Pick<Screening, "status" | "pending_count">, matches?: readonly Pick<ScreeningMatch, "status">[]): Tone {
  if (s.status === "clear") return "ok";
  if (matches?.some((m) => m.status === "confirmed")) return "block";
  return s.pending_count > 0 ? "warn" : "ok";
}

/** "0.94" → 94. */
export function scorePercent(score: string): number {
  const n = Number(score);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

const MATCH_ORDER: Record<MatchType, number> = { exact: 0, strong: 1, possible: 2 };
const STATUS_ORDER: Record<MatchStatus, number> = { pending: 0, confirmed: 1, cleared: 2 };

/** Pending first, then the closest hits. */
export function sortMatches<T extends Pick<ScreeningMatch, "status" | "match_type" | "score">>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || MATCH_ORDER[a.match_type] - MATCH_ORDER[b.match_type] || Number(b.score) - Number(a.score));
}

/** A screening's status and counts from its matches (what the server recomputes after each decision). */
export function rollup(matches: readonly Pick<ScreeningMatch, "status">[]): { status: ScreeningStatus; match_count: number; pending_count: number } {
  return { status: matches.length ? "potential_match" : "clear", match_count: matches.length, pending_count: matches.filter((m) => m.status === "pending").length };
}

/**
 * Where a party stands, from its screenings (newest decides): never screened, clear, held (undecided matches),
 * confirmed (a match was confirmed), or outdated (screened against a list version that is no longer current).
 */
export type PartyScreeningState = "never" | "clear" | "held" | "confirmed" | "outdated";

export function partyScreeningState(
  screenings: readonly Pick<Screening, "screened_at" | "pending_count" | "status" | "lists">[],
  confirmedCount = 0,
  currentLists?: readonly Pick<ScreeningList, "code" | "current_version">[],
): PartyScreeningState {
  const last = [...screenings].sort((a, b) => b.screened_at.localeCompare(a.screened_at))[0];
  if (!last) return "never";
  if (screenings.some((s) => s.pending_count > 0)) return "held";
  if (confirmedCount > 0) return "confirmed";
  if (currentLists && isOutdated(last, currentLists)) return "outdated";
  return "clear";
}

/** The run used a list version that is no longer the current one (a re-screen is queued after list updates). */
export function isOutdated(s: Pick<Screening, "lists">, current: readonly Pick<ScreeningList, "code" | "current_version">[]): boolean {
  return s.lists.some((l) => {
    const cur = current.find((c) => c.code === l.code)?.current_version?.label;
    return !!cur && cur !== l.version_label;
  });
}

/** Parties whose records are held now (any undecided match). */
export function heldPartyIds(screenings: readonly Pick<Screening, "party_id" | "pending_count">[]): Set<string> {
  return new Set(screenings.filter((s) => s.pending_count > 0).map((s) => s.party_id));
}

/** Header counts for SCR-01. */
export function screeningSummary(screenings: readonly Pick<Screening, "status" | "pending_count" | "party_id">[]) {
  return {
    total: screenings.length,
    clear: screenings.filter((s) => s.status === "clear").length,
    potential: screenings.filter((s) => s.status === "potential_match").length,
    pending_matches: screenings.reduce((n, s) => n + s.pending_count, 0),
    held_parties: heldPartyIds(screenings).size,
  };
}

/** Whether the person can decide matches (owner, finance: `screening:decide`). */
export function canDecide(permissions: readonly string[]): boolean {
  return permissions.includes("screening:decide");
}

/** The refusal a held record shows (other modules render it from 409 `screening_unresolved`). */
export const SCREENING_HOLD_CODE = "screening_unresolved";
