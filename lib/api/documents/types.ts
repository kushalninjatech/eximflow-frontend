import type { Tone } from "@/lib/api/core/types";

export type DocumentKind = "bl_draft" | "booking_confirmation" | "packing_list" | "certificate_of_origin" | "certificate_of_analysis";

/** Reading (extraction) progress of an inbound document. */
export type ExtractionStatus = "reading" | "extracted" | "failed";

/** Review state after Document check. */
export type ReviewStatus = "reading" | "needs_review" | "correction_requested" | "checked";

export type DocumentListFilter = "all" | "needs_review" | "correction_requested" | "checked";

export type FindingSeverity = "blocking" | "warning" | "info";

/** The person's call on one finding. */
export type FindingDecision = "correct" | "accept" | "dismiss";

export interface DocumentSource {
  /** Who issued it: "Evergreen". */
  from: string;
  /** Who passed it on: "BlueWave". */
  via?: string;
  channel: "email" | "whatsapp" | "upload";
}

export interface FindingCounts {
  blocking: number;
  warning: number;
  open: number;
  /** Blocking findings that still need a decision. */
  open_blocking: number;
  /** Findings the person added to the correction request. */
  to_correct: number;
  total: number;
}

/** The shipment cut-off a document matters for, e.g. the SI cut-off for a BL draft. */
export interface DocumentCutoff {
  /** "SI cut-off" */
  label: string;
  at: string;
}

/** Review states a person can set by hand on the Documents board (`PATCH /documents/{id}`). */
export type ManualReviewStatus = "needs_review" | "checked";

export interface DocumentsViewPreference {
  view: "list" | "board" | "timeline" | "calendar";
  group_by: "status" | "shipment";
}

export interface DocumentSummary {
  id: string;
  kind: DocumentKind;
  /** "BL draft", "Packing list" */
  kind_label: string;
  /** "BL draft v2" */
  title: string;
  shipment_ref: string;
  customer: string;
  cargo: string;
  source: DocumentSource;
  received_at: string;
  /** When reading finished; null while reading. */
  read_at: string | null;
  /** When the review finished (checked or correction requested); null until then. */
  reviewed_at: string | null;
  cutoff: DocumentCutoff | null;
  extraction: ExtractionStatus;
  review: ReviewStatus;
  fields_count: number;
  /** 0..1, null while reading. */
  lowest_confidence: number | null;
  finding_counts: FindingCounts;
}

export interface FieldEvidence {
  page: number;
  /** Normalised [x, y, w, h] on the page image (0..1). */
  bbox?: [number, number, number, number];
  quote: string;
}

export interface DocumentField {
  key: string;
  label: string;
  value: string;
  confidence: number;
  status: "match" | "mismatch" | "check";
  /** Sources it was compared with: "Invoice", "Booking". */
  compared_with: string[];
  evidence: FieldEvidence;
}

export interface Finding {
  id: string;
  /** 1-based number shown on the page and the card. */
  n: number;
  field: string;
  title: string;
  severity: FindingSeverity;
  /** Value on this document. */
  current: string;
  /** Value the sources agree on. */
  expected: string;
  expected_source: string;
  reasoning: string;
  /** Line used in the correction request, e.g. "HS code: 5205.23 (not 5205.24)". */
  correction: string;
  decision: FindingDecision | null;
}

/** A run of text on the rendered page; `field` ties it to a finding's highlight. */
export interface PaperSpan {
  text: string;
  field?: string;
  /** Show the finding number inline before this span (when the label is not numbered). */
  marker?: boolean;
}

export interface PaperCell {
  label?: string;
  /** Number this cell's label with the finding on `field`. */
  label_field?: string;
  lines: PaperSpan[][];
}

/** A row of the rendered page: one full-width block or cells laid out on a grid. */
export interface PaperRow {
  /** Grid column weights, e.g. [1, 1] or [1.2, 0.8, 2, 1]. Defaults to one column. */
  cols?: number[];
  /** Span both halves of the page (default) or one half. */
  half?: boolean;
  heading?: { title: string; reference: string };
  cells: PaperCell[];
}

export interface DocumentDetail extends DocumentSummary {
  page_count: number;
  /** Issuer's reference, e.g. the B/L number. */
  reference: string;
  /** "v3" — what the corrected version will be called. */
  next_version_label: string;
  compared_with: { label: string; ok: boolean }[];
  fields: DocumentField[];
  findings: Finding[];
  /** One-line summary of the matching fields: "containers, seals, packages…" */
  matched_summary: string;
  /** Who receives correction requests for this document. */
  correction_recipient: { name: string; short_name: string; role: string; recipient_class: "forwarder" | "supplier" | "carrier" };
  /** Pending or sent correction request created from this review. */
  correction_approval_id: string | null;
  /** Text layer of each page for the mock renderer. The http adapter serves page images instead. */
  layout?: PaperRow[];
}

export interface SendCorrectionResult {
  document: DocumentDetail;
  approval_id: string | null;
}

export const SEVERITY: Record<FindingSeverity, { label: string; tone: Tone }> = {
  blocking: { label: "Blocking", tone: "block" },
  warning: { label: "Check", tone: "warn" },
  info: { label: "Info", tone: "info" },
};

export const DECISION_LABEL: Record<FindingDecision, string> = {
  correct: "Added to correction request",
  accept: "Accepted as is",
  dismiss: "Marked not an issue",
};
