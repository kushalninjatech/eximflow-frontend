/**
 * The upload dialog (DOC-02): which files the API takes, a type guess from the file name (a person confirms it),
 * and the metadata rules (`subject_type` with `subject_id`; a record link or a subject, not both).
 */
import type { UploadDocumentInput } from "../types";

/** PDF, PNG, JPEG or TIFF (the API answers 415 otherwise). */
export const UPLOAD_MIME_TYPES: readonly string[] = ["application/pdf", "image/png", "image/jpeg", "image/tiff"];
export const UPLOAD_ACCEPT = ".pdf,.png,.jpg,.jpeg,.tif,.tiff,application/pdf,image/png,image/jpeg,image/tiff";
/** 25 MB (the API answers 413 above it). */
export const UPLOAD_MAX_BYTES = 25 * 1024 * 1024;

const EXT_MIME: Record<string, string> = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", tif: "image/tiff", tiff: "image/tiff" };

export function mimeOf(file: { type?: string; name?: string }): string {
  if (file.type && UPLOAD_MIME_TYPES.includes(file.type)) return file.type;
  const ext = (file.name ?? "").split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? file.type ?? "application/octet-stream";
}

export type UploadProblem = "type" | "size" | "empty" | "subject_pair" | "subject_and_link";

export function validateFile(file: { size: number; type?: string; name?: string }): UploadProblem | null {
  if (!UPLOAD_MIME_TYPES.includes(mimeOf(file))) return "type";
  if (file.size === 0) return "empty";
  if (file.size > UPLOAD_MAX_BYTES) return "size";
  return null;
}

export function validateUploadMeta(meta: Omit<UploadDocumentInput, "file">): UploadProblem | null {
  if ((meta.subject_type == null) !== (meta.subject_id == null)) return "subject_pair";
  const linked = meta.shipment_id || meta.sales_order_id || meta.purchase_order_id || meta.replaces_document_id;
  if (meta.subject_type && linked) return "subject_and_link";
  return null;
}

/** Name patterns → document type code (first match wins). The person always confirms the type. */
const GUESSES: readonly [RegExp, string][] = [
  [/\b(bl|b\/l|bill[\s_-]*of[\s_-]*lading|obl|mbl|hbl)\b.*\bdraft\b|\bdraft\b.*\b(bl|bill[\s_-]*of[\s_-]*lading)\b/i, "BL_DRAFT"],
  [/\b(bl|b\/l|bill[\s_-]*of[\s_-]*lading|obl|mbl|hbl)\b/i, "BL"],
  [/\b(awb|air[\s_-]*waybill)\b/i, "AWB"],
  [/\b(booking|bkg)[\s_-]*(conf|confirmation)?\b/i, "BKG"],
  [/\b(commercial[\s_-]*)?invoice\b|\bci\b|\brechnung\b|\bfactura\b|\bfacture\b/i, "CI"],
  [/\bpacking[\s_-]*list\b|\bpl\b|\bpackliste\b/i, "PL"],
  [/\b(coo|certificate[\s_-]*of[\s_-]*origin|origin)\b/i, "COO"],
  [/\b(coa|certificate[\s_-]*of[\s_-]*analysis|analysis)\b/i, "COA"],
  [/\b(phyto|phytosanitary)\b/i, "PHYTO"],
  [/\b(fumig|ispm)\w*/i, "FUMIG"],
  [/\b(insurance|policy|ins)\b/i, "INS"],
  [/\b(inspection|sgs|bureau[\s_-]*veritas|intertek)\b/i, "INSP"],
  [/\b(sds|msds|safety[\s_-]*data)\b/i, "SDS"],
  [/\b(dgd|dangerous[\s_-]*goods)\b/i, "DGD"],
  [/\b(shipping[\s_-]*bill|eei|mrn|export[\s_-]*declaration)\b/i, "EXPORT_DECL"],
];

export function guessTypeFromName(name: string): string | null {
  const base = name.replace(/\.[a-z0-9]+$/i, "").replace(/[_.]+/g, " ");
  for (const [re, code] of GUESSES) if (re.test(base)) return code;
  return null;
}
