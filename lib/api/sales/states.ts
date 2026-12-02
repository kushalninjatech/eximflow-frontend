/**
 * Status machines for enquiries (requirements), quotations and sales orders, as the backend runs
 * them (app/services/order_states.py, ADR 0024). Screens use these to show only the moves that
 * will succeed (board drops, action menus) and to explain the ones that won't; the mock adapters
 * enforce exactly the same tables, so the demo refuses what the server would.
 */
import type { Schema } from "@/lib/api/core/typed";
import type { Tone } from "@/lib/api/core/types";

export type RequirementStatus = Schema<"RequirementStatus">;
export type QuotationStatus = Schema<"QuotationStatus">;
export type SalesOrderStatus = Schema<"SalesOrderStatus">;
export type PipelineKind = Schema<"PipelineKind">;

type Table<S extends string> = Readonly<Record<S, readonly S[]>>;

export const REQUIREMENT_TRANSITIONS: Table<RequirementStatus> = {
  new: ["analysing", "quoted", "lost", "cancelled"],
  analysing: ["new", "quoted", "lost", "cancelled"],
  // quoted → analysing: the buyer changed the requirement and it needs another look.
  quoted: ["analysing", "won", "lost", "cancelled"],
  won: [],
  // Reopen a lost requirement when the buyer comes back.
  lost: ["new"],
  cancelled: [],
};

export const QUOTATION_TRANSITIONS: Table<QuotationStatus> = {
  draft: ["sent"],
  sent: ["accepted", "rejected", "expired", "superseded"],
  rejected: ["superseded"],
  expired: ["superseded"],
  accepted: [],
  superseded: [],
};

export const SALES_ORDER_TRANSITIONS: Table<SalesOrderStatus> = {
  draft: ["pi_issued", "confirmed", "cancelled"],
  pi_issued: ["confirmed", "cancelled"],
  confirmed: ["partially_shipped", "shipped", "cancelled"],
  partially_shipped: ["shipped"],
  shipped: ["closed"],
  closed: [],
  cancelled: [],
};

/** Moving into these needs a reason (kept on the record and in the audit log). */
export const REASON_REQUIRED: ReadonlySet<string> = new Set(["lost", "cancelled", "rejected"]);

/** Where a record's content (lines, prices, terms) may still change. */
export const REQUIREMENT_EDITABLE: ReadonlySet<RequirementStatus> = new Set(["new", "analysing", "quoted", "lost"]);
export const QUOTATION_EDITABLE: ReadonlySet<QuotationStatus> = new Set(["draft"]);
export const SALES_ORDER_PRICES_EDITABLE: ReadonlySet<SalesOrderStatus> = new Set(["draft"]);
export const SALES_ORDER_OPEN: ReadonlySet<SalesOrderStatus> = new Set(["draft", "pi_issued", "confirmed", "partially_shipped", "shipped"]);
/** Quotations that count on boards by default (superseded revisions would double the value). */
export const QUOTATION_LIVE: ReadonlySet<QuotationStatus> = new Set(["draft", "sent", "accepted", "rejected", "expired"]);
export const REVISABLE: ReadonlySet<QuotationStatus> = new Set(["sent", "rejected", "expired"]);
/** Margin approval applies to draft and sent quotations. */
export const MARGIN_STATUSES: ReadonlySet<QuotationStatus> = new Set(["draft", "sent"]);
/** Enquiries not yet quoted are archived; later ones are marked lost or cancelled. */
export const REQUIREMENT_ARCHIVABLE: ReadonlySet<RequirementStatus> = new Set(["new", "analysing"]);
/** Sales order statuses from which suppliers may be ordered: the buyer has committed. */
export const PURCHASABLE: ReadonlySet<SalesOrderStatus> = new Set(["confirmed", "partially_shipped"]);
/** An order changes through an amendment (with a reason) once it was agreed. */
export const AMENDABLE: ReadonlySet<SalesOrderStatus> = new Set(["draft", "pi_issued", "confirmed", "partially_shipped"]);
/** Lines are cancelled or short-closed on orders the buyer agreed (a draft is just edited). */
export const CANCELLABLE: ReadonlySet<SalesOrderStatus> = new Set(["pi_issued", "confirmed", "partially_shipped", "shipped"]);
/** Shipments are created from orders the buyer committed to (SO-06). */
export const SHIPPABLE: ReadonlySet<SalesOrderStatus> = new Set(["pi_issued", "confirmed", "partially_shipped"]);

/** Pipeline stages (SAL-01): open by default, closed with `include_closed`. */
export const PIPELINE_OPEN: Readonly<Record<PipelineKind, readonly string[]>> = {
  requirement: ["new", "analysing", "quoted"],
  quotation: ["draft", "sent"],
  sales_order: ["draft", "pi_issued", "confirmed", "partially_shipped", "shipped"],
};
export const PIPELINE_CLOSED: Readonly<Record<PipelineKind, readonly string[]>> = {
  requirement: ["won", "lost", "cancelled"],
  quotation: ["accepted", "rejected", "expired"],
  sales_order: ["closed", "cancelled"],
};
export const PIPELINE_LABELS: Readonly<Record<PipelineKind, string>> = { requirement: "Enquiries", quotation: "Quotations", sales_order: "Sales orders" };

export const STATUS_LABELS: Readonly<Record<string, string>> = {
  new: "New",
  analysing: "Analysing",
  quoted: "Quoted",
  won: "Won",
  lost: "Lost",
  cancelled: "Cancelled",
  draft: "Draft",
  sent: "Sent",
  accepted: "Accepted",
  rejected: "Rejected",
  expired: "Expired",
  superseded: "Superseded",
  pi_issued: "PI issued",
  confirmed: "Confirmed",
  partially_shipped: "Partially shipped",
  shipped: "Shipped",
  closed: "Closed",
};

/** Colour = meaning: warn while it waits on us, ok when it moved forward, block when it ended badly. */
export const STATUS_TONES: Readonly<Record<string, Tone>> = {
  new: "info",
  analysing: "info",
  quoted: "neutral",
  won: "ok",
  lost: "block",
  cancelled: "neutral",
  draft: "warn",
  sent: "info",
  accepted: "ok",
  rejected: "block",
  expired: "warn",
  superseded: "neutral",
  pi_issued: "info",
  confirmed: "ok",
  partially_shipped: "info",
  shipped: "ok",
  closed: "neutral",
};

export function statusLabel(status: string): string {
  return STATUS_LABELS[status] ?? status.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
}

export function statusTone(status: string): Tone {
  return STATUS_TONES[status] ?? "neutral";
}

export function canTransition<S extends string>(table: Table<S>, from: S, to: S): boolean {
  return (table[from] ?? []).includes(to);
}

/** Why a move is refused, in the backend's words; null when allowed. */
export function transitionRefusal<S extends string>(kind: string, table: Table<S>, from: S, to: S, reason?: string | null): { code: "bad_transition" | "reason_required"; message: string } | null {
  if (!canTransition(table, from, to)) {
    return { code: "bad_transition", message: `A ${kind} can't move from ${statusLabel(from)} to ${statusLabel(to)}.` };
  }
  if (REASON_REQUIRED.has(to) && !(reason && reason.trim())) return { code: "reason_required", message: "Give a reason." };
  return null;
}

/** "This quotation can't be changed once it is sent." */
export function notEditableMessage(kind: string, status: string): string {
  return `This ${kind} can't be changed once it is ${statusLabel(status).toLowerCase()}.`;
}
