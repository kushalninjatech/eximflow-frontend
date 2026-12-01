import type { Money } from "@/lib/api/core/types";

export type PartyType = "customer" | "supplier" | "forwarder" | "cha" | "bank" | "carrier";
export type PartyChannel = "email" | "whatsapp" | "portal" | "phone";
/** The page's view, saved with the person's view preferences. */
export type PartiesLayout = "split" | "list" | "board" | "timeline" | "calendar";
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
  /** Channels you have a contact on; the preferred channel is always one of them. */
  reachable_channels: PartyChannel[];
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
  /** When a proposed fact should be confirmed or forgotten by; null once decided. */
  review_by: string | null;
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
  /** Reclassify the party. TODO(verify): not in backend brief §5 (PATCH there edits rules and channel only). */
  type?: PartyType;
}

export interface PartiesViewPreferences {
  layout: PartiesLayout;
  group_by: PartiesGroupBy;
  show_empty: boolean;
}

/** A stretch of time a party is involved in: an open order or a shipment. */
export interface PartyWindow {
  id: string;
  kind: "order" | "shipment";
  ref: string;
  label: string;
  start: string;
  end: string;
}

export type PartyEventKind = "follow_up" | "payment_due" | "sailing" | "arrival" | "fact_review";

/** A dated thing to do or watch with a party. `at` is an ISO instant or a YYYY-MM-DD day. */
export interface PartyEvent {
  id: string;
  kind: PartyEventKind;
  at: string;
  title: string;
  /** Order or shipment reference, when there is one. */
  ref: string | null;
  amount?: Money;
}

/** `GET /parties/schedule` — per party, its open orders and shipments and what is due. TODO(verify): not in backend brief §5. */
export interface PartySchedule {
  party_id: string;
  windows: PartyWindow[];
  events: PartyEvent[];
}
