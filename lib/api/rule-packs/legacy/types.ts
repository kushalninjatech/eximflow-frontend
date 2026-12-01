import type { Evidence } from "@/lib/api/core/types";

export type RulePackKind = "global_default" | "country" | "built_in" | "built_in_edited" | "custom";

/** Country pack the rule pack belongs to (backend ADR 0003): `_global` is the default for every country. */
export interface PackCountry {
  code: string;
  name: string;
}

export type IfMissing = "blocks" | "warns";

export interface Rule {
  id: string;
  /** Condition in the rule language, e.g. `UN class in (3, 8)` or `always`. */
  condition: string;
  document: string;
  issuer: string;
  lead_days: number;
  anchor: string;
  if_missing: IfMissing;
  /** Changed since the last published version. */
  draft?: boolean;
  /** Added from an AI suggestion that a person accepted. */
  from_suggestion?: boolean;
}

export type RuleInput = Omit<Rule, "id" | "draft" | "from_suggestion"> & { id?: string };

export interface RulePackSummary {
  id: string;
  name: string;
  kind: RulePackKind;
  kind_label: string;
  version: string;
  next_version: string;
  updated_at: string;
  country: PackCountry;
  description: string;
  /** "Applies when" chips. */
  scope: string[];
  rule_count: number;
  doc_count: number;
  shipments_using: number;
  pending_suggestions: number;
  has_unpublished_changes: boolean;
}

export interface RulePack extends RulePackSummary {
  rules: Rule[];
}

export interface RulePackUpdate {
  rules: RuleInput[];
  publish: boolean;
}

export type SuggestionStatus = "pending" | "accepted" | "rejected";

export interface SuggestionEvidence extends Evidence {
  shipment_ref?: string;
}

export interface RuleSuggestion {
  id: string;
  pack_id: string;
  status: SuggestionStatus;
  /** "from tracking and follow-up history" */
  source_label: string;
  reason: string;
  confidence: number;
  evidence: SuggestionEvidence[];
  rule: RuleInput;
  created_at: string;
}

export interface NewPackInput {
  name: string;
  country_code: string;
  description: string;
  scope: string[];
}

export interface LibraryPack {
  id: string;
  name: string;
  country: PackCountry;
  description: string;
  rule_count: number;
  added: boolean;
}

/** A sample shipment the preview evaluates rules against. Attribute keys are rule-language fields. */
export interface SampleShipment {
  ref: string;
  label: string;
  attributes: Record<string, string[]>;
  flags: string[];
}

export interface PreviewOverrides {
  payment?: string;
  container?: string;
}

export interface PreviewResult {
  sample: SampleShipment;
  required: { rule: Rule }[];
  skipped: { rule: Rule; reason: string }[];
  blocks: number;
  warns: number;
}
