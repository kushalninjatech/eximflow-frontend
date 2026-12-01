// Rules for the Documents index, shared by the board (to explain a refused drop at once)
// and the mock adapter (which mirrors the backend's guard).
import type { DocumentSummary, ReviewStatus } from "./types";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * Why a document can't be moved from its review status to `to` by hand, or null when it can.
 * Only two moves are a person's own call: marking a fully decided document checked, and reopening a checked one.
 * A correction request is only ever made from the review, so it goes through Approvals (nothing is sent by a drop).
 */
export function reviewMoveRefusal(doc: DocumentSummary, to: ReviewStatus): string | null {
  const from = doc.review;
  if (from === to) return null;
  if (from === "reading") return "Still being read. It can be reviewed once reading finishes.";
  if (to === "reading") return "Reading is done by AI. A read document can’t go back to it.";
  if (to === "correction_requested") return "Correction requests are sent from the review, so they go through Approvals. Open the document to send one.";
  if (from === "correction_requested") return "A correction request is out. The corrected version comes back here for review.";
  if (to === "checked") {
    const c = doc.finding_counts;
    if (c.open_blocking > 0) return `Decide the ${plural(c.open_blocking, "blocking finding")} first`;
    if (c.open > 0) return `Decide the ${plural(c.open, "open finding")} first`;
    if (c.to_correct > 0) return `${plural(c.to_correct, "finding is", "findings are")} marked for correction. Send the correction request from the review.`;
  }
  return null;
}

/** True when a refusal is about decisions still to make, so the review is the place to go next. */
export function needsDecisions(doc: DocumentSummary): boolean {
  return doc.review === "needs_review" && (doc.finding_counts.open > 0 || doc.finding_counts.to_correct > 0);
}

/** Search on the Documents index: document type or title, shipment ref, customer and source. */
export function matchesDocument(doc: DocumentSummary, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [doc.kind_label, doc.title, doc.shipment_ref, doc.customer, doc.source.from, doc.source.via ?? "", doc.source.channel].join(" ").toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}
