/**
 * Received-document fields and their evidence (DOC-05, DOC-13): summaries, review order, evidence boxes for the
 * page viewer, the field list view model, and confidence thresholds (calibration is a port of the backend's
 * extraction threshold calibration: the lowest score at which accepted values reach the target precision).
 */
import type { Tone } from "@/lib/api/core/types";
import type { DocumentField, DocumentFields, FieldGroupRead, FieldSignals, FieldStatus, FieldSummary, LabelledScore, ReviewReason } from "../types";
import { FIELD_GROUP_ORDER } from "./status";

/** The default threshold when a field type isn't calibrated (backend `DEFAULT_THRESHOLD`). */
export const DEFAULT_THRESHOLD = 0.85;

/** The key a field is addressed by in the UI: `key` or `key[row]` for line fields. */
export function fieldId(f: Pick<DocumentField, "key" | "row_index">): string {
  return f.row_index === null || f.row_index === undefined ? f.key : `${f.key}[${f.row_index}]`;
}

export function parseFieldId(id: string): { key: string; row_index: number | null } {
  const m = /^(.+)\[(\d+)\]$/.exec(id);
  return m ? { key: m[1], row_index: Number(m[2]) } : { key: id, row_index: null };
}

/** Every field in display order (groups in FIELD_GROUP_ORDER, rows ascending). */
export function allFields(doc: Pick<DocumentFields, "groups">): DocumentField[] {
  const groups = [...doc.groups].sort((a, b) => FIELD_GROUP_ORDER.indexOf(a.group) - FIELD_GROUP_ORDER.indexOf(b.group));
  return groups.flatMap((g) => [...g.fields].sort((a, b) => (a.row_index ?? -1) - (b.row_index ?? -1)));
}

/** Recompute the summary the API sends (used after optimistic edits). */
export function summarize(fields: readonly DocumentField[]): FieldSummary {
  const s: FieldSummary = { auto_accepted: 0, confirmed: 0, corrected: 0, needs_review: 0, total: fields.length, lowest_confidence: null, lowest_confidence_field: null };
  for (const f of fields) {
    s[f.status] += 1;
    if (f.confidence !== null && f.confidence !== undefined && (s.lowest_confidence === null || f.confidence < s.lowest_confidence)) {
      s.lowest_confidence = f.confidence;
      s.lowest_confidence_field = f.key;
    }
  }
  return s;
}

/** Rebuild groups (lowest confidence per group) after a field changes. */
export function regroup(groups: readonly FieldGroupRead[]): FieldGroupRead[] {
  return groups.map((g) => {
    const confs = g.fields.map((f) => f.confidence).filter((c): c is number => typeof c === "number");
    return { ...g, lowest_confidence: confs.length ? Math.min(...confs) : null };
  });
}

/** Replace one field in a fields response and recompute the summary (optimistic correct/confirm). */
export function replaceField(doc: DocumentFields, next: DocumentField): DocumentFields {
  const groups = regroup(doc.groups.map((g) => ({ ...g, fields: g.fields.map((f) => (fieldId(f) === fieldId(next) ? next : f)) })));
  const missing = doc.missing.filter((m) => m.key !== next.key || next.value === null);
  return { ...doc, groups, missing, summary: summarize(groups.flatMap((g) => g.fields)) };
}

/**
 * Review order (J/K on DOC-13): what a person must look at first — needs review, then high-stakes not yet
 * confirmed, then the rest; lower confidence first inside each band.
 */
export function reviewQueue(fields: readonly DocumentField[]): DocumentField[] {
  const band = (f: DocumentField) => (f.status === "needs_review" ? 0 : f.is_high_stakes && f.status === "auto_accepted" ? 1 : 2);
  return [...fields].sort((a, b) => band(a) - band(b) || (a.confidence ?? 1) - (b.confidence ?? 1) || a.key.localeCompare(b.key));
}

/** Fields still waiting for a person (the "N to check" badge). */
export function pendingCount(fields: readonly DocumentField[]): number {
  return fields.filter((f) => f.status === "needs_review").length;
}

/** Share of fields a person or the AI has settled, 0–100 (floor). */
export function reviewProgress(s: FieldSummary): number {
  if (!s.total) return 100;
  return Math.floor(((s.total - s.needs_review) * 100) / s.total);
}

export function confidenceTone(confidence: number | null | undefined, threshold = DEFAULT_THRESHOLD): Tone {
  if (confidence === null || confidence === undefined) return "neutral";
  if (confidence >= threshold) return "ok";
  if (confidence >= threshold - 0.15) return "warn";
  return "block";
}

export function fieldTone(f: Pick<DocumentField, "status" | "confidence">, threshold = DEFAULT_THRESHOLD): Tone {
  if (f.status === "confirmed" || f.status === "corrected") return "ok";
  if (f.status === "needs_review") return confidenceTone(f.confidence, threshold) === "ok" ? "warn" : confidenceTone(f.confidence, threshold);
  return confidenceTone(f.confidence, threshold);
}

/** Who set the value: a person, or the AI (shown with the AI mark and "97% confident"). */
export function fieldOrigin(f: Pick<DocumentField, "status" | "ai_run_id" | "reviewed_by">): "person" | "ai" | "ai_confirmed" {
  if (f.status === "corrected" || (!f.ai_run_id && f.reviewed_by)) return "person";
  if (f.status === "confirmed") return "ai_confirmed";
  return "ai";
}

/* ---------------- evidence boxes (page viewer) ---------------- */

/** The page viewer's box (same shape as components/ui/documents `EvidenceBox`). */
export interface EvidenceBoxView {
  id: string;
  page: number;
  bbox: [number, number, number, number];
  label?: string;
  tone?: "info" | "warn" | "block" | "ok" | "ai";
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/**
 * One box per evidence span (a field may span several boxes on several pages). Boxes are normalised 0..1 from the
 * top-left; out-of-range values are clamped and inverted ones swapped, so a bad reading never draws off the page.
 */
export function evidenceBoxes(fields: readonly DocumentField[], threshold = DEFAULT_THRESHOLD): EvidenceBoxView[] {
  const out: EvidenceBoxView[] = [];
  for (const f of fields) {
    const tone: EvidenceBoxView["tone"] = f.status === "needs_review" ? (fieldTone(f, threshold) === "block" ? "block" : "warn") : f.status === "auto_accepted" ? "ai" : "ok";
    f.evidence.forEach((e, ei) => {
      const boxes = e.boxes.length ? e.boxes : e.bbox ? [e.bbox] : [];
      boxes.forEach((b, bi) => {
        const [x0, x1] = [clamp01(Math.min(b.x0, b.x1)), clamp01(Math.max(b.x0, b.x1))];
        const [y0, y1] = [clamp01(Math.min(b.y0, b.y1)), clamp01(Math.max(b.y0, b.y1))];
        out.push({ id: `${fieldId(f)}#${ei}.${bi}`, page: e.page_number, bbox: [x0, y0, x1, y1], label: f.label, tone });
      });
    });
  }
  return out;
}

/** The box id a field opens first ("Show on page"), or null when the field has no evidence. */
export function firstBoxId(f: DocumentField): string | null {
  const e = f.evidence.findIndex((ev) => ev.boxes.length > 0 || ev.bbox !== null);
  return e < 0 ? null : `${fieldId(f)}#${e}.0`;
}

/** The field a box belongs to (click a box → select the field). */
export function fieldIdOfBox(boxId: string): string {
  return boxId.split("#")[0];
}

/** The field list's row (same shape as components/ui/documents `ExtractedField`). */
export interface ExtractedFieldView {
  key: string;
  label: string;
  value: string | null;
  confidence?: number;
  status?: "ok" | "mismatch" | "missing";
  expected?: string;
  boxId?: string;
  mono?: boolean;
}

const MONO_TYPES = new Set(["code", "number", "money", "date"]);

/** Map API fields to the field list rows; `expected` comes from the document check (field key → record value). */
export function toFieldViews(fields: readonly DocumentField[], expected: Record<string, string> = {}): ExtractedFieldView[] {
  return fields.map((f) => {
    const id = fieldId(f);
    const exp = expected[f.key];
    const status: ExtractedFieldView["status"] = f.value === null ? "missing" : exp !== undefined && normalizeText(exp) !== normalizeText(f.value) ? "mismatch" : "ok";
    return {
      key: id,
      label: f.row_index === null || f.row_index === undefined ? f.label : `${f.label} ${f.row_index + 1}`,
      value: f.value,
      ...(f.status === "auto_accepted" || f.status === "needs_review" ? { confidence: f.confidence ?? undefined } : {}),
      status,
      ...(status === "mismatch" ? { expected: exp } : {}),
      ...(firstBoxId(f) ? { boxId: firstBoxId(f)! } : {}),
      mono: MONO_TYPES.has(f.data_type),
    };
  });
}

/** Case-, space- and punctuation-insensitive text for comparisons ("normalized_text" operator). */
export function normalizeText(s: string | null | undefined): string {
  return (s ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/* ---------------- AI reading signals and thresholds (DOC-13) ---------------- */

/** Why the AI left a field for a person, most important first (catalogue keys `reasons.<value>`). */
export const REVIEW_REASON_ORDER: readonly ReviewReason[] = [
  "instructions_in_document",
  "type_conflict",
  "second_opinion_disagrees",
  "validator_failed",
  "no_evidence_box",
  "evidence_not_aligned",
  "below_threshold",
  "second_opinion_unavailable",
  "not_calibrated",
];

export function sortedReasons(reasons: readonly ReviewReason[]): ReviewReason[] {
  return [...new Set(reasons)].sort((a, b) => REVIEW_REASON_ORDER.indexOf(a) - REVIEW_REASON_ORDER.indexOf(b));
}

/**
 * Whether a value read by the AI is accepted without a person (backend extraction auto-accept): evidence found and
 * aligned, the validator passed, the second opinion (if any) agrees, no instructions in the document, and the score
 * at or above the field's threshold. Returns the reasons when it isn't.
 */
export function autoAcceptReasons(s: Pick<FieldSignals, "evidence_found" | "evidence_aligned" | "validator_passed" | "second_opinion" | "score" | "threshold">, documentFlags: { instructions?: boolean; typeConflict?: boolean } = {}): ReviewReason[] {
  const r: ReviewReason[] = [];
  if (documentFlags.instructions) r.push("instructions_in_document");
  if (documentFlags.typeConflict) r.push("type_conflict");
  if (!s.evidence_found) r.push("no_evidence_box");
  else if (!s.evidence_aligned) r.push("evidence_not_aligned");
  if (s.validator_passed === false) r.push("validator_failed");
  if (s.second_opinion === "disagree") r.push("second_opinion_disagrees");
  if (s.second_opinion === "unavailable") r.push("second_opinion_unavailable");
  if (s.threshold === null || s.threshold === undefined) r.push("not_calibrated");
  else if (s.score === null || s.score === undefined || s.score < s.threshold) r.push("below_threshold");
  return r;
}

export function statusFromSignals(reasons: readonly ReviewReason[]): FieldStatus {
  return reasons.length ? "needs_review" : "auto_accepted";
}

/** A threshold a person types: 0.5–0.99 (the backend refuses outside 0..1; below 0.5 accepts guesses). */
export function validateThreshold(v: number | string): "range" | null {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0.5 && n <= 0.99 ? null : "range";
}

export interface CalibrationOutcome {
  threshold: number | null;
  precision: number | null;
  coverage: number | null;
  support: number;
  skipped?: "too_few" | "unreachable";
}

/**
 * The lowest score at which the values accepted (score ≥ t) reach `targetPrecision`, with at least `minSupport`
 * accepted examples. Coverage is the share of all examples accepted. Ties keep the lowest threshold (most coverage).
 */
export function calibrate(examples: readonly LabelledScore[], targetPrecision = 0.98, minSupport = 30): CalibrationOutcome {
  if (examples.length < minSupport) return { threshold: null, precision: null, coverage: null, support: examples.length, skipped: "too_few" };
  const scores = [...new Set(examples.map((e) => e.score))].sort((a, b) => a - b);
  for (const t of scores) {
    const accepted = examples.filter((e) => e.score >= t);
    if (accepted.length < minSupport) break;
    const precision = accepted.filter((e) => e.correct).length / accepted.length;
    if (precision >= targetPrecision) {
      return { threshold: t, precision: round4(precision), coverage: round4(accepted.length / examples.length), support: accepted.length };
    }
  }
  return { threshold: null, precision: null, coverage: null, support: examples.length, skipped: "unreachable" };
}

const round4 = (n: number) => Math.round(n * 10_000) / 10_000;
