// Module-level mock state for documents. Sending a correction request creates an approval in the approvals mock.
import { createCorrectionRequestMock } from "@/lib/api/approvals/mock-state";
import { ApiError, mockNotFound } from "@/lib/api/core";
import { demoTenant, demoUser } from "@/lib/auth/session";
import { formatTime } from "@/lib/format";
import { countFindings, documentsFixture } from "./fixtures";
import { reviewMoveRefusal } from "./rules";
import type { DocumentDetail, DocumentListFilter, DocumentSummary, DocumentsViewPreference, FindingDecision, ManualReviewStatus, SendCorrectionResult } from "./types";

let docs: DocumentDetail[] | null = null;

export const DEFAULT_DOCUMENTS_PREFERENCE: DocumentsViewPreference = { view: "list", group_by: "status" };
const PREF_KEY = "pref:documents";
let preference: DocumentsViewPreference = DEFAULT_DOCUMENTS_PREFERENCE;

function all(): DocumentDetail[] {
  if (!docs) docs = documentsFixture();
  return docs;
}

/** Tests only: back to the fixture. */
export function resetDocumentsMock(): void {
  docs = null;
  preference = DEFAULT_DOCUMENTS_PREFERENCE;
}

export function toSummary(d: DocumentDetail): DocumentSummary {
  return {
    id: d.id,
    kind: d.kind,
    kind_label: d.kind_label,
    title: d.title,
    shipment_ref: d.shipment_ref,
    customer: d.customer,
    cargo: d.cargo,
    source: d.source,
    received_at: d.received_at,
    read_at: d.read_at,
    reviewed_at: d.reviewed_at,
    cutoff: d.cutoff,
    extraction: d.extraction,
    review: d.review,
    fields_count: d.fields_count,
    lowest_confidence: d.lowest_confidence,
    finding_counts: d.finding_counts,
  };
}

export function listDocumentsMock(filter: DocumentListFilter = "all"): DocumentSummary[] {
  return all()
    .filter((d) => filter === "all" || d.review === filter)
    .sort((a, b) => Date.parse(b.received_at) - Date.parse(a.received_at))
    .map(toSummary);
}

export function getDocumentMock(id: string): DocumentDetail {
  return all().find((d) => d.id === id) ?? mockNotFound("Document");
}

export function decideFindingMock(id: string, findingId: string, decision: FindingDecision | null): DocumentDetail {
  const d = getDocumentMock(id);
  if (d.review === "correction_requested" || d.review === "checked") {
    throw new ApiError({ title: "Already reviewed", status: 409, detail: "This document’s findings were already sent" });
  }
  const f = d.findings.find((x) => x.id === findingId) ?? mockNotFound("Finding");
  f.decision = decision;
  d.finding_counts = countFindings(d.findings);
  return d;
}

/**
 * "Send correction request": every finding needs a decision. Findings added to the correction request
 * become an approval (nothing leaves without one); with none to correct the document is marked checked.
 */
export function sendCorrectionMock(id: string): SendCorrectionResult {
  const d = getDocumentMock(id);
  const open = d.findings.filter((f) => f.decision === null).length;
  if (open > 0) throw new ApiError({ title: "Decisions missing", status: 422, detail: `${open} finding${open === 1 ? "" : "s"} still need a decision` });
  if (d.review !== "needs_review") throw new ApiError({ title: "Already reviewed", status: 409, detail: "This document’s findings were already sent" });

  const pick = (k: FindingDecision) => d.findings.filter((f) => f.decision === k).map((f) => f.correction);
  const corrections = pick("correct");
  if (corrections.length === 0) {
    d.review = "checked";
    d.reviewed_at = new Date().toISOString();
    return { document: d, approval_id: null };
  }
  const corrected = new Set(d.findings.filter((f) => f.decision === "correct").map((f) => f.field));
  const confidence = Math.min(1, ...d.fields.filter((f) => corrected.has(f.key)).map((f) => f.confidence));
  const via = d.source.via ? ` via ${d.source.via}` : "";
  const approval = createCorrectionRequestMock({
    document_id: d.id,
    document_title: d.title,
    document_reference: d.reference,
    next_version_label: d.next_version_label,
    shipment_ref: d.shipment_ref,
    recipient: { name: d.correction_recipient.name, short_name: d.correction_recipient.short_name, recipient_class: d.correction_recipient.recipient_class },
    source_line: `${d.title} arrived from ${d.source.from}${via} at ${formatTime(d.received_at)}.`,
    corrections,
    accepted: pick("accept"),
    dismissed: pick("dismiss"),
    confidence,
    sender_name: demoUser.name.split(" ")[0],
    company_name: demoTenant.name,
  });
  d.review = "correction_requested";
  d.reviewed_at = new Date().toISOString();
  d.correction_approval_id = approval.id;
  return { document: d, approval_id: approval.id };
}

/**
 * Board move: mark a fully decided document checked, or reopen a checked one.
 * Mirrors the backend guard; never creates or sends a correction request.
 */
export function setReviewMock(id: string, to: ManualReviewStatus): DocumentSummary {
  const d = getDocumentMock(id);
  const refusal = reviewMoveRefusal(toSummary(d), to);
  if (refusal) {
    const undecided = d.review === "needs_review" && to === "checked";
    throw new ApiError({ title: undecided ? "Decisions missing" : "Not allowed", status: undecided ? 422 : 409, detail: refusal });
  }
  d.review = to;
  d.reviewed_at = to === "checked" ? new Date().toISOString() : null;
  return toSummary(d);
}

export function getDocumentsPreferenceMock(): DocumentsViewPreference {
  try {
    const raw = window.localStorage.getItem(PREF_KEY);
    if (raw) return { ...DEFAULT_DOCUMENTS_PREFERENCE, ...(JSON.parse(raw) as Partial<DocumentsViewPreference>) };
  } catch {
    // storage unavailable: fall back to memory
  }
  return preference;
}

export function saveDocumentsPreferenceMock(p: DocumentsViewPreference): DocumentsViewPreference {
  preference = p;
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {
    // storage unavailable: memory only
  }
  return p;
}
