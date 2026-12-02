/**
 * Per-buyer document rules (PTY-03f, PTY-08; backend party_document_requirement_service.py, ADR 0093).
 * - One live rule per document type per party (a second one is a 409 `document_requirement_exists`).
 * - Rules are kept for customers. Every write re-plans the required documents of that customer's open shipments
 *   (`shipments_refreshed` in the response) so the UI can say "Updated 3 open shipments".
 */
import type { DocumentRequirement, DocumentRequirementCreate, Legalisation, RequirementStage, RuleConditions, RuleProvider } from "../types";

/** Backend copy.DOCUMENT_TYPES (codes are stable; names are the English fallback for the catalogue). */
export const DOCUMENT_TYPES: Record<string, string> = {
  PI: "Proforma invoice",
  CI: "Commercial invoice",
  PL: "Packing list",
  SI: "Shipping instructions",
  VGM: "Verified gross mass declaration",
  LC_COVER: "Bank covering letter (LC presentation or collection)",
  QUOTATION: "Quotation",
  SUPPLIER_PO: "Purchase order to supplier",
  BKG: "Booking confirmation",
  BL_DRAFT: "Bill of lading (draft)",
  BL: "Bill of lading",
  AWB: "Air waybill",
  CMR: "Road consignment note (CMR)",
  CIM: "Rail consignment note (CIM)",
  COO: "Certificate of origin (non-preferential)",
  COO_PREF: "Certificate or statement of origin (preferential)",
  HEALTH: "Health certificate",
  PHYTO: "Phytosanitary certificate",
  FUMIG: "Fumigation / ISPM 15 treatment certificate",
  NWPD: "Non-wood packing declaration",
  DGD: "Dangerous goods declaration",
  SDS: "Safety data sheet",
  COA: "Certificate of analysis",
  INS: "Insurance certificate",
  INSP: "Inspection certificate",
  DRAFT: "Bill of exchange (draft)",
  BC: "Beneficiary certificate",
  EXPORT_DECL: "Export customs declaration",
  IMPORT_DECL: "Import customs declaration",
  ENS: "Entry summary declaration (ICS2)",
  ISF: "Importer security filing (10+2)",
  REACH_CONF: "REACH registration confirmation",
  API_WC: "Written confirmation for active substances",
  GMP_CERT: "GMP certificate",
  ORGANIC_COI: "Organic certificate of inspection",
  HALAL: "Halal certificate",
  KC_CERT: "KC safety confirmation",
  MILL_CERT: "Mill test certificate (melt and pour)",
  SHIPPING_ADVICE: "Shipping advice",
  OTHER: "Other document",
};

export function documentTypeName(code: string, override?: string | null): string {
  return override?.trim() || DOCUMENT_TYPES[code] || code;
}

export const STAGES: readonly RequirementStage[] = ["planning", "booking", "docs", "customs", "at_sea", "arrived", "payment"];
export const LEGALISATIONS: readonly Legalisation[] = ["none", "chamber_of_commerce", "apostille", "embassy", "consulate", "notary"];
export const PROVIDERS: readonly RuleProvider[] = ["seller", "buyer", "supplier", "forwarder", "carrier", "broker", "authority", "inspection_agency", "insurer", "bank", "us"];

export type RuleIssueCode = "type_required" | "type_taken" | "originals_range" | "copies_range" | "lead_time_range" | "conditional_needs_conditions" | "not_customer";
export interface RuleIssue {
  field: string;
  code: RuleIssueCode;
}

/** Validate a rule form against the party's live rules (one per document type). */
export function validateRule(
  input: Partial<DocumentRequirementCreate>,
  live: readonly Pick<DocumentRequirement, "id" | "document_type_code" | "archived_at">[],
  editingId?: string,
): RuleIssue[] {
  const issues: RuleIssue[] = [];
  const code = input.document_type_code?.trim();
  if (!editingId && !code) issues.push({ field: "document_type_code", code: "type_required" });
  if (code && live.some((r) => !r.archived_at && r.document_type_code === code && r.id !== editingId)) issues.push({ field: "document_type_code", code: "type_taken" });
  const range = (v: number | null | undefined, max: number) => v !== null && v !== undefined && (!Number.isInteger(v) || v < 0 || v > max);
  if (range(input.originals, 20)) issues.push({ field: "originals", code: "originals_range" });
  if (range(input.copies, 50)) issues.push({ field: "copies", code: "copies_range" });
  if (range(input.lead_time_days, 365)) issues.push({ field: "lead_time_days", code: "lead_time_range" });
  if (input.level === "conditional" && conditionCount(input.conditions ?? {}) === 0) issues.push({ field: "conditions", code: "conditional_needs_conditions" });
  return issues;
}

export const RULE_ISSUE_TEXT: Record<RuleIssueCode, string> = {
  type_required: "Choose the document.",
  type_taken: "This customer already has a rule for that document. Change it instead.",
  originals_range: "Originals are 0 to 20.",
  copies_range: "Copies are 0 to 50.",
  lead_time_range: "Lead time is 0 to 365 days.",
  conditional_needs_conditions: "Say when this document is needed, or make it mandatory.",
  not_customer: "Document rules are kept for customers (parties with the customer role).",
};

/** How many condition fields narrow the rule. */
export function conditionCount(c: RuleConditions | Record<string, unknown>): number {
  return Object.values(c).filter((v) => (Array.isArray(v) ? v.length > 0 : v !== null && v !== undefined)).length;
}

/** "2 originals + 3 copies", "Copies only: 2", "" when neither is set. */
export function setsText(r: Pick<DocumentRequirement, "originals" | "copies">): string {
  const parts: string[] = [];
  if (r.originals) parts.push(`${r.originals} original${r.originals === 1 ? "" : "s"}`);
  if (r.copies) parts.push(`${r.copies} cop${r.copies === 1 ? "y" : "ies"}`);
  return parts.join(" + ");
}

/** Plain-language conditions: "Only for CIF, CIP · Destination DE, NL · Sea". */
export function conditionsText(c: RuleConditions | Record<string, unknown>): string {
  const x = c as RuleConditions;
  const parts: string[] = [];
  if (x.incoterms?.length) parts.push(`Incoterms ${x.incoterms.join(", ")}`);
  if (x.destination_countries?.length) parts.push(`to ${x.destination_countries.join(", ")}`);
  if (x.origin_countries?.length) parts.push(`from ${x.origin_countries.join(", ")}`);
  if (x.transport_modes?.length) parts.push(x.transport_modes.join(", "));
  if (x.payment_methods?.length) parts.push(`paid by ${x.payment_methods.join(", ").replace(/_/g, " ")}`);
  if (x.hs_prefixes?.length) parts.push(`HS ${x.hs_prefixes.join(", ")}`);
  if (x.product_categories?.length) parts.push(x.product_categories.join(", "));
  if (x.lc_present === true) parts.push("under an LC");
  if (x.lc_present === false) parts.push("without an LC");
  if (x.preference_claimed === true) parts.push("when preference is claimed");
  return parts.join(" · ");
}

/** Live rules in shipment order (stage), then by document name. */
export function sortRules<T extends Pick<DocumentRequirement, "needed_by_stage" | "document_type_code" | "document_type_name" | "archived_at">>(rules: readonly T[]): T[] {
  return [...rules].sort(
    (a, b) =>
      Number(!!a.archived_at) - Number(!!b.archived_at) ||
      STAGES.indexOf(a.needed_by_stage) - STAGES.indexOf(b.needed_by_stage) ||
      documentTypeName(a.document_type_code, a.document_type_name).localeCompare(documentTypeName(b.document_type_code, b.document_type_name)),
  );
}

/** Document types not yet covered by a live rule (the picker in PTY-08 offers these first). */
export function availableTypes(live: readonly Pick<DocumentRequirement, "document_type_code" | "archived_at">[]): string[] {
  const taken = new Set(live.filter((r) => !r.archived_at).map((r) => r.document_type_code));
  return Object.keys(DOCUMENT_TYPES).filter((c) => !taken.has(c));
}
