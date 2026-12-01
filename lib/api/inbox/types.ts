import type { Tone } from "@/lib/api/core/types";

export type InboxChannel = "email" | "whatsapp" | "portal";

/** `GET /inbox/threads?filter=` */
export type InboxFilter = "all" | "email" | "whatsapp" | "needs_action";

/** Intake outcome shown as the thread's tag. `held` = security screen stopped it (fraud signals). */
export type ThreadTagKind = "filed" | "action" | "held" | "new_order";

export interface ThreadTag {
  kind: ThreadTagKind;
  label: string;
}

/** What the thread is linked to. `null` = needs linking. */
export interface ThreadLink {
  kind: "shipment" | "order";
  id: string;
  /** "EXP-0418", "PO 4500-2231" */
  label: string;
  /** "Rhein Chemie · INNSA → DEHAM · DG Class 3" */
  line: string;
}

export interface ThreadRow {
  id: string;
  channel: InboxChannel;
  /** Display name of the sender (or "Unknown sender" when the security screen can't match a party). */
  from: string;
  subject: string;
  last_at: string;
  unread: boolean;
  tag: ThreadTag;
  link: ThreadLink | null;
  /** Shown instead of a link label when nothing is linked yet, e.g. "New shipment draft". */
  unlinked_label?: string;
}

export interface ExtractedFact {
  key: string;
  value: string;
  confidence: number;
}

/** Suggested next step on the Inbox card. Anything that leaves the company is a draft for Approvals. */
export type SuggestedAction =
  | { id: string; label: string; primary: boolean; kind: "open"; href: string }
  | { id: string; label: string; primary: boolean; kind: "mark_fraud" }
  | { id: string; label: string; primary: boolean; kind: "verify_by_phone" };

export type RiskFlagKind = "lookalike_domain" | "bank_change" | "prompt_injection" | "urgency";

export interface RiskFlag {
  kind: RiskFlagKind;
  label: string;
  detail: string;
}

export interface ThreadMessage {
  id: string;
  direction: "in" | "out";
  author: string;
  /** Sender address or handle, e.g. "ops@bluewave". */
  address?: string;
  body: string;
  at: string;
  /** For outbound messages: how it left, e.g. "Sent for you · approved by you". */
  sent_note?: string;
}

export interface Attachment {
  id: string;
  name: string;
  pages: number;
  /** Document id when the attachment was read into Documents. */
  document_id?: string;
}

export interface ReplyDraft {
  approval_id: string;
  instruction: string;
  body: string;
  created_at: string;
}

export interface ThreadParty {
  name: string;
  note: string;
  /** Contact on the party record (never taken from the message itself). */
  contact_on_file?: string;
}

export type ThreadSecurity =
  | { status: "clear" }
  | { status: "held"; flags: RiskFlag[] }
  | { status: "fraud"; flags: RiskFlag[]; at: string };

export interface ThreadDetail extends ThreadRow {
  summary: { head: string; text: string };
  facts: ExtractedFact[];
  actions: SuggestedAction[];
  security: ThreadSecurity;
  party: ThreadParty;
  attachments: Attachment[];
  messages: ThreadMessage[];
  drafts: ReplyDraft[];
}

export interface InboxList {
  items: ThreadRow[];
  next_cursor: string | null;
  stats: { new: number; auto_filed: number };
}

/** A shipment or order a thread can be linked to. */
export interface LinkTarget {
  kind: "shipment" | "order";
  id: string;
  label: string;
  line: string;
}

export interface LinkInput {
  shipment_id?: string;
  order_id?: string;
}

export interface ReplyDraftResult {
  approval_id: string;
  draft: ReplyDraft;
}

export const TAG_TONE: Record<ThreadTagKind, Tone> = { filed: "ok", action: "warn", held: "block", new_order: "info" };
