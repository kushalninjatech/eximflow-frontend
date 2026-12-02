/**
 * Regulatory watch (backend ADR 0210 §10, wave AG6): AI proposes country-pack changes with citations; a person
 * approves to apply them. Not in openapi.json yet; shapes follow the ADR's `PackChangeProposal` and `reg_sources`.
 * // MOCK: /regulatory-watch/* not in openapi.json
 */

export type ProposalStatus = "proposed" | "approved" | "applied" | "rejected" | "superseded";
export type ChangeKind = "parameter" | "threshold" | "incentive" | "declaration" | "tax_id" | "document";
export type ValueType = "decimal" | "percent" | "days" | "months" | "money" | "text" | "list" | "date";

export interface Citation {
  url: string;
  regulator: string;
  title: string;
  retrieved_at: string;
  sha256: string;
  /** Verbatim from the stored snapshot. */
  quote: string;
  /** Page, section or paragraph. */
  locator: string;
  /** The quote was found verbatim in the snapshot (checked by code, not by a model). */
  quote_verified: boolean;
}

export interface SecondOpinion {
  /** A model from another family read the same change. */
  agrees: boolean;
  proposed_value: string | null;
  note: string | null;
}

export interface RecordRef {
  type: string;
  id: string;
  label: string;
}

export interface PackChangeProposal {
  id: string;
  version: number;
  /** Pack code: ISO country, or "EU". */
  pack: string;
  pack_name: string;
  kind: ChangeKind;
  target_key: string;
  target_label: string;
  value_type: ValueType;
  /** Unit or currency ("%", "months", "USD"). */
  unit: string | null;
  /** Values as text; lists are newline-separated. Decimals are decimal strings. */
  current_value: string | null;
  proposed_value: string;
  effective_from: string;
  effective_to: string | null;
  summary: string;
  citations: Citation[];
  second_opinion: SecondOpinion;
  status: ProposalStatus;
  detected_at: string;
  updated_at: string;
  decided_by: { id: string; name: string } | null;
  decided_at: string | null;
  decision_note: string | null;
  /** What in this workspace the change touches. */
  impact: { records: RecordRef[]; open_count: number; rule_suggestions: number };
  superseded_by: string | null;
}

export interface ProposalPage {
  items: PackChangeProposal[];
  next_cursor: string | null;
  /** Counts per status for the filter tabs (whole list, not this page). */
  counts: Record<ProposalStatus, number>;
}

export interface ProposalQuery {
  pack?: string | null;
  status?: ProposalStatus | null;
  cursor?: string | null;
  limit?: number;
}

export interface RegSource {
  id: string;
  pack: string;
  regulator: string;
  url: string;
  kind: "html" | "pdf" | "rss" | "api";
  /** Cron-like description ("Daily 06:00 UTC"). */
  schedule: string;
  last_checked_at: string | null;
  last_change_at: string | null;
  status: "ok" | "failing" | "blocked_by_terms";
}

export interface ApproveBody {
  /** Required when the second opinion disagrees: why the person accepts the first reading. */
  override_note?: string | null;
}

/** How a value changes, for the diff view. */
export type ValueDiff =
  | { kind: "numeric"; from: string | null; to: string; delta: string | null; pct: string | null; direction: "up" | "down" | "same" | "new" }
  | { kind: "text"; parts: { kind: "same" | "added" | "removed"; text: string }[] }
  | { kind: "list"; added: string[]; removed: string[]; kept: string[] };
