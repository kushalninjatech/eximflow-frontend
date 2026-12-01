import type { Money } from "@/lib/api/core/types";

export type PartyType = "customer" | "supplier" | "forwarder" | "cha" | "bank" | "carrier";
export type PartyChannel = "email" | "whatsapp" | "portal" | "phone";
export type PartiesLayout = "split" | "list" | "board";
export type PartiesGroupBy = "type" | "channel";

/**
 * A registration or tax identifier. Labels come from the party's country pack
 * (e.g. "VAT", "EIN", "TRN"), so the UI renders whatever the data carries.
 */
export interface PartyIdentifier {
  label: string;
  value: string;
}

/** A headline stat; money stays Money so it is formatted, never pre-rendered. */
export type PartyStat = { label: string; value: string } | { label: string; money: Money };

export interface PartyRow {
  id: string;
  name: string;
  type: PartyType;
  city: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  identifiers: PartyIdentifier[];
  /** Open shipments or jobs with this party; null when not applicable. */
  open_count: number | null;
  preferred_channel: PartyChannel;
  languages: string[];
  hours: string;
  headline: PartyStat;
  primary_contact: string | null;
  /** Learned facts waiting for a person to confirm. */
  memory_pending: number;
}

export interface PartyContact {
  id: string;
  name: string;
  role: string;
  address: string;
  channel: PartyChannel;
}

export interface DocumentRule {
  id: string;
  text: string;
  source: string;
  /** Rule that came from a learned fact; it only applies once that fact is confirmed. */
  memory_id?: string;
}

export interface PartyDetail extends PartyRow {
  stats: PartyStat[];
  contacts: PartyContact[];
  document_rules: DocumentRule[];
}

export type MemoryStatus = "proposed" | "confirmed" | "rejected";

/** "Learned from your history": proposed facts are never used until a person confirms them. */
export interface MemoryItem {
  id: string;
  party_id: string;
  text: string;
  /** The job that learned it, e.g. "Smart inbox", "Cross-check". */
  learned_by: string;
  /** What it was learned from, e.g. "your 3 corrections on EXP-0352, 0371, 0384". */
  evidence: string;
  confidence: number;
  status: MemoryStatus;
  decided_at: string | null;
}

export interface PartiesQuery {
  type?: PartyType;
  q?: string;
}

export interface PartiesList {
  items: PartyRow[];
  next_cursor: string | null;
  /** Counts per type over the whole directory, for the type filter. */
  counts: Record<PartyType | "all", number>;
}

export interface PartyPatch {
  /** Full replacement list; rules without an id are new. */
  document_rules?: { id?: string; text: string; source?: string; memory_id?: string }[];
  preferred_channel?: PartyChannel;
}

export interface PartiesViewPreferences {
  layout: PartiesLayout;
  group_by: PartiesGroupBy;
  show_empty: boolean;
}
