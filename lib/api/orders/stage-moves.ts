import type { OrderDetail, OrderRow, OrderStage } from "./types";

/**
 * Stage rules for moving an order by hand (Board drag and drop, `PATCH /orders/{id} {stage}`).
 * The board's `check` and the mock adapter use the same function, so a drop is refused with the same reason
 * the backend gives. Nothing here sends: the stages that imply sending create a draft for Approvals.
 */

export const STAGES: readonly OrderStage[] = ["requirement", "quotation_sent", "po_received", "pi_issued"];

export const STAGE_NAME: Record<OrderStage, string> = {
  requirement: "Requirement",
  quotation_sent: "Quotation sent",
  po_received: "PO received",
  pi_issued: "PI issued",
};

/** What a person does to reach each stage. */
const HOW_TO_REACH: Record<OrderStage, string> = {
  requirement: "",
  quotation_sent: "Draft the quotation first.",
  po_received: "That needs the buyer's PO.",
  pi_issued: "Draft the PI once the PO is in.",
};

/** Stages that a drop turns into a draft waiting in Approvals. */
export const DRAFTING_STAGES: Partial<Record<OrderStage, "quotation" | "pi">> = { quotation_sent: "quotation", pi_issued: "pi" };

/** A human reason the order can't move to `to`, or null when it can. */
export function stageMoveRefusal(o: Pick<OrderRow, "ref" | "stage" | "stage_blocker">, to: OrderStage): string | null {
  const from = STAGES.indexOf(o.stage);
  const target = STAGES.indexOf(to);
  if (target === from) return null;
  if (target < from) return `Orders only move forward. Open ${o.ref} to draft a revision instead.`;
  if (target > from + 1) {
    const skipped = STAGES[from + 1];
    return `${o.ref} can't skip ${STAGE_NAME[skipped]}. ${HOW_TO_REACH[skipped]}`;
  }
  if (to === "po_received") return `The PO comes from the buyer. When it arrives, AI links it to ${o.ref}.`;
  return o.stage_blocker;
}

/** Why an order can't reach its next stage yet, from its analysis and actions. */
export function stageBlocker(o: Pick<OrderDetail, "ref" | "stage" | "actions" | "analysis">): string | null {
  if (o.stage === "requirement" && !o.actions.some((a) => a.kind === "quotation_draft")) {
    const gap = o.analysis.fields.find((f) => f.gap);
    return gap ? `${o.ref} can't be quoted yet: ${gap.label.toLowerCase()} · ${gap.value}.` : `${o.ref} has no priced quotation to draft yet.`;
  }
  if (o.stage === "po_received" && !o.actions.some((a) => a.kind === "pi_draft")) return `${o.ref} has no PI to draft yet.`;
  return null;
}
