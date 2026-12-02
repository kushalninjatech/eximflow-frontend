/**
 * Rule packs (SET-12, ONB-06) and AI rule suggestions (AI-08): editor helpers on top of the engine —
 * condition summaries, rule keys, version diffs, what a suggestion would change.
 */
import type { Schema } from "@/lib/api/core/typed";
import type { Defaulted } from "@/lib/api/setup/adapter";
import { DOCUMENT_TYPE_NAMES, isValidJurisdiction, packProblems, type DependencySpec, type PackSnapshot, type RuleConditions, type RuleSpec } from "./engine";
import { tSetup } from "@/lib/api/setup/copy";
import { getLocaleContext } from "@/lib/locale-context";

export * from "./engine";

export type RulePack = Schema<"RulePackRead">;
export type RulePackDetail = Schema<"RulePackDetail">;
export type RulePackCreate = Omit<Schema<"RulePackCreate">, "dependencies" | "rules"> & { rules?: RuleSpec[]; dependencies?: DependencySpec[] };
export type RulePackUpdate = Omit<Schema<"RulePackUpdate">, "dependencies" | "rules"> & { rules: RuleSpec[]; dependencies?: DependencySpec[] };
export type RulePackVersion = Schema<"RulePackVersionRead">;
export type RuleSuggestion = Schema<"RuleSuggestionRead">;
export type RuleSuggestionCreate = Omit<Defaulted<Schema<"RuleSuggestionCreate">, "source">, "proposed_rule"> & { proposed_rule: RuleSpec };
export type CheckRule = Schema<"CheckRuleRead">;
export type CheckRuleUpdate = Schema<"CheckRuleUpdate">;
export type RequiredDocumentsPreview = Schema<"RequiredDocumentsPreview">;

export const RULE_KEY_RE = /^[a-z0-9_][a-z0-9_.-]{1,99}$/;
export const DOC_CODE_RE = /^[A-Z][A-Z0-9_]{1,31}$/;
export const PACK_CODE_RE = /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,39}$/;

export const STAGE_LABELS: Record<RuleSpec["needed_by_stage"], string> = { planning: "Planning", booking: "Booking", docs: "Documents", customs: "Customs", at_sea: "At sea", arrived: "Arrived", payment: "Payment" };
export const PROVIDER_LABELS: Record<RuleSpec["provider"], string> = { seller: "Seller", buyer: "Buyer", supplier: "Supplier", forwarder: "Forwarder", carrier: "Carrier", broker: "Customs broker", authority: "Authority", inspection_agency: "Inspection agency", insurer: "Insurer", bank: "Bank", us: "Us" };

export function documentName(code: string): string {
  return DOCUMENT_TYPE_NAMES[code] ?? code;
}

/** "Sodium benzoate to EU" → "sodium_benzoate_to_eu" (unique against `taken` by suffixing). */
export function ruleKeyFrom(name: string, taken: readonly string[] = []): string {
  const base = (name.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "rule").slice(0, 90).padEnd(2, "_");
  let key = base;
  for (let i = 2; taken.includes(key); i++) key = `${base}_${i}`;
  return key;
}

/** One-line summary of a rule's conditions: "Export · Destination in EU · HS 29 · CIF, CFR". */
export function conditionSummary(c: RuleConditions | undefined): string {
  if (!c) return tSetup("logic.rules.summary.every");
  const parts: string[] = [];
  if (c.trade_directions?.length) parts.push(orList(c.trade_directions.map((d) => (d === "export" ? tSetup("logic.rules.summary.export") : tSetup("logic.rules.summary.import")))));
  if (c.origin_countries?.length) parts.push(tSetup("logic.rules.summary.from", { list: c.origin_countries.join(", ") }));
  if (c.origin_regions?.length) parts.push(tSetup("logic.rules.summary.from", { list: c.origin_regions.join(", ") }));
  if (c.destination_countries?.length) parts.push(tSetup("logic.rules.summary.to", { list: c.destination_countries.join(", ") }));
  if (c.destination_regions?.length) parts.push(tSetup("logic.rules.summary.to", { list: c.destination_regions.join(", ") }));
  if (c.hs_prefixes?.length) parts.push(`HS ${c.hs_prefixes.join(", ")}`);
  if (c.product_categories?.length) parts.push(c.product_categories.join(", "));
  if (c.product_flags_any?.length) parts.push(orList(c.product_flags_any.map((f) => f.replace(/_/g, " "))));
  if (c.product_flags_none?.length) parts.push(tSetup("logic.rules.summary.not", { list: c.product_flags_none.map((f) => f.replace(/_/g, " ")).join(", ") }));
  if (c.incoterms?.length) parts.push(c.incoterms.join(", "));
  if (c.payment_methods?.length) parts.push(c.payment_methods.map((p) => p.replace(/_/g, " ")).join(", "));
  if (c.transport_modes?.length) parts.push(tSetup("logic.rules.summary.by", { list: orList(c.transport_modes) }));
  if (c.packing_materials?.length) parts.push(tSetup("logic.rules.summary.packing", { list: c.packing_materials.join(", ") }));
  if (c.lc_present != null) parts.push(c.lc_present ? tSetup("logic.rules.summary.lc") : tSetup("logic.rules.summary.no_lc"));
  if (c.preference_claimed != null) parts.push(c.preference_claimed ? tSetup("logic.rules.summary.preference") : tSetup("logic.rules.summary.no_preference"));
  return parts.length ? parts.join(" · ") : tSetup("logic.rules.summary.every");
}

/** Form check for one rule (the server repeats these in the schema). */
export function ruleErrors(r: Partial<RuleSpec>, others: readonly RuleSpec[] = []): Record<string, string> {
  const e: Record<string, string> = {};
  if (!r.name?.trim()) e.name = tSetup("logic.rules.name");
  if (!r.rule_key || !RULE_KEY_RE.test(r.rule_key)) e.rule_key = tSetup("logic.rules.key_format");
  else if (others.some((o) => o.rule_key === r.rule_key)) e.rule_key = tSetup("logic.rules.key_taken", { key: r.rule_key });
  if (!r.document_type_code || !DOC_CODE_RE.test(r.document_type_code)) e.document_type_code = tSetup("logic.rules.document");
  if (!r.needed_by_stage) e.needed_by_stage = tSetup("logic.rules.stage");
  if (!r.provider) e.provider = tSetup("logic.rules.provider");
  if (r.lead_time_days != null && (r.lead_time_days < 0 || r.lead_time_days > 365)) e.lead_time_days = tSetup("logic.rules.lead_time");
  for (const cc of [...(r.conditions?.origin_countries ?? []), ...(r.conditions?.destination_countries ?? [])]) if (!/^[A-Z]{2}$/.test(cc)) e.conditions = tSetup("logic.rules.country_code", { code: cc });
  return e;
}

export function packErrors(v: { code?: string; name?: string; jurisdiction?: string; rules?: readonly RuleSpec[]; dependencies?: readonly DependencySpec[] }): string[] {
  const out: string[] = [];
  if (v.code !== undefined && !PACK_CODE_RE.test(v.code)) out.push(tSetup("logic.rules.pack_code"));
  if (v.name !== undefined && !v.name.trim()) out.push(tSetup("logic.rules.pack_name"));
  if (v.jurisdiction !== undefined && !isValidJurisdiction(v.jurisdiction)) out.push(tSetup("logic.rules.jurisdiction"));
  return [...out, ...packProblems(v.rules ?? [], v.dependencies ?? [])];
}

export interface VersionDiff {
  added: RuleSpec[];
  removed: RuleSpec[];
  changed: { before: RuleSpec; after: RuleSpec; fields: string[] }[];
}

/** What a draft changes against the published version (by rule key). */
export function diffVersions(before: readonly RuleSpec[], after: readonly RuleSpec[]): VersionDiff {
  const b = new Map(before.map((r) => [r.rule_key, r]));
  const a = new Map(after.map((r) => [r.rule_key, r]));
  const changed: VersionDiff["changed"] = [];
  for (const [k, r] of a) {
    const old = b.get(k);
    if (!old) continue;
    const fields = [...new Set([...Object.keys(old), ...Object.keys(r)])].filter((f) => JSON.stringify(old[f as keyof RuleSpec] ?? null) !== JSON.stringify(r[f as keyof RuleSpec] ?? null)).sort();
    if (fields.length) changed.push({ before: old, after: r, fields });
  }
  return { added: [...a.values()].filter((r) => !b.has(r.rule_key)), removed: [...b.values()].filter((r) => !a.has(r.rule_key)), changed };
}

/** The engine input for a pack: its draft (when testing) or its published version. */
export function snapshotOf(pack: RulePackDetail, use: "draft" | "published" = "published"): PackSnapshot | null {
  const v = use === "draft" ? (pack.draft ?? pack.published) : pack.published;
  if (!v) return null;
  return { pack_code: pack.code, jurisdiction: pack.jurisdiction, version_no: v.version_no, rules: v.rules, dependencies: v.dependencies };
}

export type PackState = "draft_only" | "published" | "published_with_draft" | "archived";

export function packState(p: Pick<RulePackDetail, "archived_at" | "draft" | "published">): PackState {
  if (p.archived_at) return "archived";
  if (p.published && p.draft) return "published_with_draft";
  return p.published ? "published" : "draft_only";
}

/** A suggestion's confidence as a whole percent ("0.87" → 87), null when not given. */
export function suggestionConfidence(s: Pick<RuleSuggestion, "confidence">): number | null {
  if (!s.confidence) return null;
  const n = Math.round(Number(s.confidence) * 100);
  return Number.isFinite(n) ? n : null;
}

/** Whether accepting would replace an existing rule (same key) or add a new one in the target pack. */
export function suggestionEffect(s: Pick<RuleSuggestion, "proposed_rule">, target: RulePackDetail | undefined): "adds" | "replaces" | "unknown" {
  const v = target?.draft ?? target?.published;
  if (!v) return "unknown";
  return v.rules.some((r) => r.rule_key === s.proposed_rule.rule_key) ? "replaces" : "adds";
}

/** Upsert a rule by key into a rule list (accepting a suggestion, saving a rule dialog). */
export function upsertRule(rules: readonly RuleSpec[], rule: RuleSpec): RuleSpec[] {
  return rules.some((r) => r.rule_key === rule.rule_key) ? rules.map((r) => (r.rule_key === rule.rule_key ? rule : r)) : [...rules, rule];
}

/** "a, b or c" in the person's language. */
function orList(items: readonly string[]): string {
  try {
    return new Intl.ListFormat(getLocaleContext().formatLocale, { type: "disjunction" }).format(items);
  } catch {
    return items.join(", ");
  }
}
