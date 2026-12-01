/**
 * Transport documents (SHP-14): BL / AWB / CMR / CIM, draft received → draft approved by us → issued by the
 * carrier → released (backend ADR 0090). Ported guards from `execution.py` so the dialog only offers what the
 * API accepts, plus AWB number check digits and the letter-of-credit consistency hints. Pure, no I/O.
 */
import type { BlForm, FreightTerms, ReleaseMethod, TransportDocument, TransportDocumentCreateInput as TransportDocumentCreate, TransportDocumentStatus, TransportDocumentType, TransportDocumentUpdate } from "./types";

export const STATUS_ORDER: readonly TransportDocumentStatus[] = ["draft", "draft_approved", "issued", "released"];
export const ISSUED: ReadonlySet<TransportDocumentStatus> = new Set(["issued", "released"]);
/** What can still change on an issued document. */
export const AFTER_ISSUE_FIELDS: ReadonlySet<string> = new Set(["notes", "document_id"]);
/** Changes that don't touch what the carrier prints: an approved draft stays approved. */
export const NON_CONTENT_FIELDS: ReadonlySet<string> = new Set(["notes", "amendment_notes", "document_id"]);

export type TdAction = "approve_draft" | "issue" | "release";

/** The one forward step from a status (each move is exactly one step; anything else is 409 illegal_transition). */
export function nextStatus(status: TransportDocumentStatus): TransportDocumentStatus | null {
  const i = STATUS_ORDER.indexOf(status);
  return i >= 0 && i < STATUS_ORDER.length - 1 ? STATUS_ORDER[i + 1] : null;
}

export function canMove(from: TransportDocumentStatus, to: TransportDocumentStatus): boolean {
  return STATUS_ORDER.indexOf(to) === STATUS_ORDER.indexOf(from) + 1;
}

export function nextAction(status: TransportDocumentStatus): TdAction | null {
  switch (status) {
    case "draft":
      return "approve_draft";
    case "draft_approved":
      return "issue";
    case "issued":
      return "release";
    case "released":
      return null;
  }
}

export function statusTone(status: TransportDocumentStatus): "info" | "warn" | "ok" | "neutral" {
  switch (status) {
    case "draft":
      return "warn";
    case "draft_approved":
      return "info";
    case "issued":
    case "released":
      return "ok";
  }
}

/** Progress for the stepper: index of the current status (0–3). */
export function statusStep(status: TransportDocumentStatus): number {
  return STATUS_ORDER.indexOf(status);
}

export type TdIssue = "transport_document_issued" | "bl_form_bl_only" | "level_required" | "number_too_long" | "count_range" | "awb_number" | "number_required" | "released_in_future";

/** Fields a person may still edit on this document. */
export function editableFields(td: Pick<TransportDocument, "status">): "all" | string[] {
  return ISSUED.has(td.status) ? [...AFTER_ISSUE_FIELDS] : "all";
}

/** True when this PATCH sends an approved draft back to draft (something the carrier prints changed). */
export function updateResetsApproval(td: TransportDocument, patch: TransportDocumentUpdate): boolean {
  if (td.status !== "draft_approved") return false;
  return Object.entries(patch).some(([k, v]) => v !== undefined && !NON_CONTENT_FIELDS.has(k) && (td as Record<string, unknown>)[k] !== v);
}

export function validateUpdate(td: TransportDocument, patch: TransportDocumentUpdate): TdIssue[] {
  const out: TdIssue[] = [];
  const keys = Object.keys(patch).filter((k) => (patch as Record<string, unknown>)[k] !== undefined);
  if (ISSUED.has(td.status) && keys.some((k) => !AFTER_ISSUE_FIELDS.has(k))) out.push("transport_document_issued");
  if (patch.bl_form && td.document_type_code !== "BL") out.push("bl_form_bl_only");
  if ("level" in patch && patch.level === null) out.push("level_required");
  out.push(...commonIssues(patch, td.document_type_code));
  return out;
}

export function validateCreate(body: TransportDocumentCreate): TdIssue[] {
  const out: TdIssue[] = [];
  const type = body.document_type_code ?? "BL";
  if (body.bl_form && type !== "BL") out.push("bl_form_bl_only");
  out.push(...commonIssues(body, type));
  return out;
}

function commonIssues(b: Partial<TransportDocumentCreate>, type: TransportDocumentType): TdIssue[] {
  const out: TdIssue[] = [];
  if (b.number && b.number.length > 64) out.push("number_too_long");
  if (b.number && type === "AWB" && !validateAwbNumber(b.number).ok) out.push("awb_number");
  for (const n of [b.originals_count, b.copies_count]) if (n !== null && n !== undefined && (!Number.isInteger(n) || n < 0 || n > 99)) out.push("count_range");
  return [...new Set(out)];
}

/** Issue needs a number: the one given now or the one already recorded (422 number_required). */
export function issueNeedsNumber(td: Pick<TransportDocument, "number">, given: string | null | undefined): boolean {
  return !given && !td.number;
}

/* ------------------------------------------------------------------ numbers */

/**
 * IATA air waybill number: 3-digit airline prefix + 8-digit serial whose last digit is the first seven mod 7.
 * Accepts "176-12345675", "176 1234 5675" or "17612345675".
 */
export function validateAwbNumber(raw: string): { ok: boolean; value: string; code: "format" | "check_digit" | null; expected?: number } {
  const digits = raw.replace(/[\s-]/g, "");
  if (!/^\d{11}$/.test(digits)) return { ok: false, value: digits, code: "format" };
  const serial = digits.slice(3);
  const expected = Number(serial.slice(0, 7)) % 7;
  if (expected !== Number(serial[7])) return { ok: false, value: digits, code: "check_digit", expected };
  return { ok: true, value: digits, code: null };
}

/** "17612345675" → "176-1234 5675" (the printed layout). */
export function formatAwbNumber(raw: string): string {
  const d = raw.replace(/[\s-]/g, "");
  return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)} ${d.slice(7)}` : raw;
}

/** A valid AWB number for a prefix and 7 serial digits (fixtures, tests). */
export function awbWithCheckDigit(prefix: string, seven: string): string {
  return `${prefix}-${seven}${Number(seven) % 7}`;
}

/* ------------------------------------------------------------------ choices */

/** The transport document a mode of transport normally uses. */
export function defaultTypeForMode(mode: string): TransportDocumentType {
  switch (mode) {
    case "air":
      return "AWB";
    case "road":
      return "CMR";
    case "rail":
      return "CIM";
    default:
      return "BL";
  }
}

/** Short code shown on chips: BL/HBL, AWB/HAWB, CMR, CIM. */
export function documentCode(td: Pick<TransportDocument, "document_type_code" | "level">): string {
  if (td.level === "house" && td.document_type_code === "BL") return "HBL";
  if (td.level === "house" && td.document_type_code === "AWB") return "HAWB";
  return td.document_type_code;
}

/** Release methods that make sense for the document (a sea waybill or an AWB has no originals to courier). */
export function releaseMethodsFor(td: Pick<TransportDocument, "document_type_code" | "bl_form">): ReleaseMethod[] {
  if (td.document_type_code !== "BL") return ["express_release", "electronic"];
  if (td.bl_form === "sea_waybill") return ["sea_waybill", "express_release", "electronic"];
  return ["originals_couriered", "bank_presentation", "telex_release", "electronic"];
}

/** Under an LC or a documentary collection the originals go to the bank. */
export function defaultReleaseMethod(td: Pick<TransportDocument, "document_type_code" | "bl_form">, payment: "lc" | "collection" | "open" | null): ReleaseMethod {
  const methods = releaseMethodsFor(td);
  if ((payment === "lc" || payment === "collection") && methods.includes("bank_presentation")) return "bank_presentation";
  return methods[0];
}

/** Who pays the main carriage under an Incoterms 2020 rule. */
export function freightTermsForIncoterm(incoterm: string | null | undefined): FreightTerms | null {
  if (!incoterm) return null;
  if (["CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"].includes(incoterm)) return "prepaid";
  if (["EXW", "FCA", "FAS", "FOB"].includes(incoterm)) return "collect";
  return null;
}

export interface LcTerms {
  originals_required: number;
  /** The LC wants the BL made out "to order" (of the bank). */
  to_order: boolean;
}

export type LcConflict = "originals_count" | "bl_form_not_order" | "freight_terms" | "not_a_bl";

/**
 * Where a BL record disagrees with what the letter of credit and the Incoterm call for (hints for the dialog,
 * the document check is the real gate).
 */
export function lcConflicts(td: Pick<TransportDocument, "document_type_code" | "bl_form" | "originals_count" | "freight_terms">, lc: LcTerms | null, incoterm?: string | null): LcConflict[] {
  const out: LcConflict[] = [];
  if (lc) {
    if (td.document_type_code !== "BL") out.push("not_a_bl");
    if (td.originals_count !== null && td.originals_count !== lc.originals_required) out.push("originals_count");
    if (lc.to_order && td.bl_form && td.bl_form !== "order") out.push("bl_form_not_order");
  }
  const expected = freightTermsForIncoterm(incoterm);
  if (expected && td.freight_terms && td.freight_terms !== expected) out.push("freight_terms");
  return out;
}

export const BL_FORMS: readonly BlForm[] = ["order", "straight", "sea_waybill"];

/** The current document of a type (the newest that isn't superseded by a later one), for the tab summary. */
export function currentDocument(docs: readonly TransportDocument[], type?: TransportDocumentType): TransportDocument | null {
  const list = docs.filter((d) => !type || d.document_type_code === type).sort((a, b) => b.created_at.localeCompare(a.created_at));
  return list.find((d) => d.level === "master") ?? list[0] ?? null;
}
