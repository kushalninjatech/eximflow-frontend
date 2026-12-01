import type { Evidence, Money, Quantity, Tone } from "@/lib/api/core/types";

/** Requirements → quotations → POs → PIs. */
export type OrderStage = "requirement" | "quotation_sent" | "po_received" | "pi_issued";
export type OrderNextStep = "needs_you" | "waiting_on_buyer" | "on_track";
export type OrderChannel = "email" | "whatsapp";
export type OrderPriority = "urgent" | "high" | "medium" | "low" | "none";

export type OrdersGroupBy = "stage" | "next_step" | "channel";
/** The page's view (List, Board, Timeline, Calendar), saved with the person's view preferences. */
export type OrdersLayout = "list" | "board" | "timeline" | "calendar";
/** Saved filter for `GET /orders?view=`: everything, or one "next step" bucket. */
export type OrdersView = "all" | OrderNextStep;

export interface OrdersQuery {
  view: OrdersView;
  group_by: OrdersGroupBy;
  channel?: OrderChannel;
  q?: string;
  show_empty?: boolean;
}

/**
 * Dates that drive the Timeline and Calendar views. Instants are ISO/UTC; plain days are YYYY-MM-DD in tenant time.
 * TODO(verify): not in backend brief §5 — the list rows there carry `updated_at` only.
 */
export interface OrderDates {
  received_at: string;
  quote_sent_at: string | null;
  /** Day the quotation's prices stop being valid. */
  quote_valid_until: string | null;
  po_received_at: string | null;
  pi_issued_at: string | null;
  /** Delivery the buyer asked for, as a day. */
  requested_delivery: string | null;
  /** When the next follow-up to the buyer is due (an instant). */
  follow_up_due: string | null;
  /** Day the PI should go out by, while a PO waits for one. */
  pi_due: string | null;
  /** Day the buyer's advance is due under the PI. */
  advance_due: string | null;
}

export interface OrderRow {
  id: string;
  /** Current human reference: RFQ-0231 → QT-26-118 → PO … → PI/26-27/089. */
  ref: string;
  /** Earlier references of the same order, oldest first. */
  previous_refs: string[];
  stage: OrderStage;
  party_id: string;
  customer: string;
  product: string;
  quantity: Quantity;
  value: Money;
  /** True while the value is an AI estimate from the requirement ("~$98K"). */
  value_estimated: boolean;
  status: { label: string; tone: Tone };
  next_step: OrderNextStep;
  priority: OrderPriority;
  channel: OrderChannel;
  /** Short AI note shown as a chip, e.g. "Read by AI", "PI drafted". */
  ai_note: string | null;
  updated_at: string;
  dates: OrderDates;
  /** Why the order can't reach its next stage yet (e.g. an open question on the drawing); null when it can. */
  stage_blocker: string | null;
}

export interface OrderGroup {
  key: string;
  label: string;
  count: number;
  /** Exact per-currency totals of the rows' values (one entry per currency). */
  sums: Money[];
  /** Some values in the group are estimates. */
  sum_estimated: boolean;
  items: OrderRow[];
}

export interface OrdersKpis {
  open_requirements: { count: number; read_by_ai_today: number };
  quotes_out: { count: number; value: Money[]; viewed_by_buyer: number };
  win_rate_90d: { pct: number; previous_pct: number };
  pos_waiting_for_pi: { count: number; oldest_at: string | null };
}

/** `GET /orders?view=&group_by=` — groups with counts and sums, rows inside. */
export interface OrdersBoard {
  group_by: OrdersGroupBy;
  groups: OrderGroup[];
  total: number;
  kpis: OrdersKpis;
}

export interface AnalysisField {
  key: string;
  label: string;
  value: string;
  /** 0..1, null for plain facts and for gaps. */
  confidence: number | null;
  /** The requirement does not state this (surfaced to the person, never guessed). */
  gap: boolean;
  evidence?: Evidence;
}

export interface QuoteLine {
  description: string;
  quantity?: Quantity;
  unit_price?: Money;
  /** e.g. "avg" when the unit price is a weighted average across sizes. */
  unit_price_note?: string;
  amount: Money;
}

export interface SuggestedQuotation {
  basis: string;
  lines: QuoteLine[];
  total_label: string;
  total: Money;
}

export type OrderAction =
  | { key: string; kind: "quotation_draft"; label: string; draft_ref: string }
  | { key: string; kind: "pi_draft"; label: string; draft_ref: string }
  | { key: string; kind: "message_draft"; label: string; purpose: string; done_text: string }
  | { key: string; kind: "link"; label: string; href: string };

export interface OrderDraft {
  id: string;
  action_key: string;
  kind: "quotation" | "pi" | "message";
  ref: string | null;
  text: string;
  approval_id: string;
  created_at: string;
}

/** `GET /orders/{id}` — the row plus the original requirement and the AI analysis. */
export interface OrderDetail extends OrderRow {
  source: {
    label: string;
    received_at: string;
    message: string;
    attachment: { name: string; pages: number } | null;
  };
  analysis: {
    kind: "requirement" | "summary";
    title: string;
    fields: AnalysisField[];
    quotation: SuggestedQuotation | null;
    checks: { tone: Tone; text: string }[];
  };
  actions: OrderAction[];
  drafts: OrderDraft[];
}

/** Result of a draft mutation: the draft waits in Approvals; nothing is sent. */
export interface OrderDraftResult {
  order: OrderDetail;
  draft: OrderDraft;
}

export interface OrdersViewPreferences {
  layout: OrdersLayout;
  group_by: OrdersGroupBy;
  show_empty: boolean;
}

/** Result of `PATCH /orders/{id} {stage}`. A stage that implies sending creates a draft for Approvals instead. */
export interface OrderStageMoveResult {
  order: OrderDetail;
  /** The quotation or PI draft the move created; it waits in Approvals and nothing is sent. */
  draft: OrderDraft | null;
}
