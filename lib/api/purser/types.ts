/** A link from an answer to the record it came from. */
export interface Citation {
  kind: "shipment" | "document" | "payment" | "approval" | "order" | "party";
  label: string;
  href: string;
}

export interface RiskItem {
  ref: string;
  who: string;
  why: string;
  /** The cut-off; the UI renders the live countdown. */
  due_at: string;
  what: string;
  href: string;
}

export type DraftedActionStatus = "needs_approval" | "sent" | "scheduled";

export interface DraftedAction {
  title: string;
  detail: string;
  status: DraftedActionStatus;
  approval_id?: string;
}

/** Structured parts of an answer. Text streams token by token; the others arrive whole. */
export type AnswerBlock =
  | { type: "text"; text: string }
  | { type: "risks"; items: RiskItem[] }
  | {
    type: "actions";
    id: string;
    items: DraftedAction[];
    /** Offer "Approve … & send" right here (the user is the approver). */
    approve_label?: string;
    /** Shown once the drafts were approved and sent. */
    sent_note?: string;
  }
  | { type: "table"; columns: string[]; numeric?: boolean[]; rows: { cells: string[]; href?: string }[] }
  | { type: "sources"; items: Citation[] }
  | { type: "note"; text: string; /** Appended as " · HH:MM" in the tenant time zone. */ at?: string };

export interface PurserMessage {
  id: string;
  role: "user" | "assistant";
  /** User messages: the question. */
  text?: string;
  /** Assistant messages: the answer. */
  blocks?: AnswerBlock[];
  status?: "done" | "stopped";
  created_at: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  updated_at: string;
  /** With a search: the bit of the conversation that matched, when it wasn't the title. */
  snippet?: string;
}

export interface Conversation extends ConversationSummary {
  messages: PurserMessage[];
}

/** Events of one streamed answer (mock: async generator · http: SSE `/stream` filtered to the conversation). */
export type PurserEvent =
  | { type: "step"; text: string }
  | { type: "token"; text: string }
  | { type: "block"; block: AnswerBlock }
  | { type: "done"; user: PurserMessage; message: PurserMessage }
  | { type: "error"; message: string };
