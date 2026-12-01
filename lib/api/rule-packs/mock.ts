// Mock adapter state for Rule packs. Module-level so mutations show up across queries.
import { ApiError } from "@/lib/api/core/errors";
import { isSearch, packMatches, ruleMatches } from "./search";
import { DAY, fromNow, mockNotFound } from "@/lib/api/core/mock";
import { applyOverrides, nextVersion, parseCondition, previewRules } from "./conditions";
import { DEFAULT_SAMPLE, LIBRARY_SEEDS, PACK_SEEDS, SAMPLE_SHIPMENTS, country, suggestionsFixture, toRuleInputs } from "./fixtures";
import type {
  LibraryPack,
  NewPackInput,
  PreviewOverrides,
  PreviewResult,
  Rule,
  RuleInput,
  RulePack,
  RulePackSummary,
  RulePackUpdate,
  RuleSuggestion,
  SampleShipment,
} from "./types";

interface StoredPack extends Omit<RulePack, "rule_count" | "doc_count" | "pending_suggestions" | "has_unpublished_changes" | "next_version"> {
  published: Rule[];
}

interface State {
  packs: StoredPack[];
  suggestions: RuleSuggestion[];
  seq: number;
}

function withIds(packId: string, inputs: RuleInput[]): Rule[] {
  return inputs.map((r, i) => ({ ...r, id: r.id ?? `${packId}-r${i + 1}` }));
}

function initialState(): State {
  return {
    packs: PACK_SEEDS.map((s) => {
      const rules = withIds(s.id, toRuleInputs(s.rules));
      return {
        id: s.id, name: s.name, kind: s.kind, kind_label: s.kind_label, version: s.version, updated_at: fromNow(-s.updated_days_ago * DAY),
        country: s.country, description: s.description, scope: s.scope, shipments_using: s.shipments_using, rules, published: rules,
      };
    }),
    suggestions: suggestionsFixture(),
    seq: 0,
  };
}

let state: State = initialState();

/** Tests only: back to the seeded fixtures. */
export function resetRulePacksMock() {
  state = initialState();
}

const SAME_KEYS: (keyof RuleInput)[] = ["condition", "document", "issuer", "lead_days", "anchor", "if_missing"];

function sameRule(a: RuleInput, b: RuleInput): boolean {
  return SAME_KEYS.every((k) => a[k] === b[k]);
}

function decorate(p: StoredPack): RulePack {
  const published = new Map(p.published.map((r) => [r.id, r]));
  const rules = p.rules.map((r) => {
    const before = published.get(r.id);
    return { ...r, draft: !before || !sameRule(before, r) };
  });
  const removed = p.published.some((r) => !p.rules.some((x) => x.id === r.id));
  const { published: _published, ...rest } = p;
  void _published;
  return {
    ...rest,
    rules,
    next_version: nextVersion(p.version),
    rule_count: rules.length,
    doc_count: new Set(rules.map((r) => r.document.toLowerCase())).size,
    pending_suggestions: state.suggestions.filter((s) => s.pack_id === p.id && s.status === "pending").length,
    has_unpublished_changes: removed || rules.some((r) => r.draft),
  };
}

function summary(p: StoredPack): RulePackSummary {
  const { rules: _rules, ...rest } = decorate(p);
  void _rules;
  return rest;
}

function find(id: string): StoredPack {
  return state.packs.find((p) => p.id === id) ?? mockNotFound("Rule pack");
}

/** `q` finds packs by their own text or by any of their rules (mirrors `GET /rule-packs?q=`). */
export function listPacks(q = ""): RulePackSummary[] {
  if (!isSearch(q)) return state.packs.map(summary);
  return state.packs.filter((p) => packMatches(summary(p), q) || decorate(p).rules.some((r) => ruleMatches(r, q))).map(summary);
}

export function getPack(id: string): RulePack {
  return decorate(find(id));
}

function validate(rules: RuleInput[]) {
  for (const r of rules) {
    const parsed = parseCondition(r.condition);
    if (!parsed.ok) throw new ApiError({ title: "Invalid rule", status: 422, detail: parsed.error });
    if (!r.document.trim()) throw new ApiError({ title: "Invalid rule", status: 422, detail: "Name the required document" });
    if (!Number.isInteger(r.lead_days) || r.lead_days < 0) throw new ApiError({ title: "Invalid rule", status: 422, detail: "Lead days must be 0 or more" });
  }
}

/** PUT /rule-packs/{id}: replaces the draft rules; `publish` makes them the next version. */
export function updatePack(id: string, body: RulePackUpdate): RulePack {
  const p = find(id);
  validate(body.rules);
  p.rules = body.rules.map((r) => {
    const existing = r.id ? p.rules.find((x) => x.id === r.id) : undefined;
    const rule: Rule = { ...r, id: r.id ?? `${p.id}-n${++state.seq}`, from_suggestion: existing?.from_suggestion };
    return rule;
  });
  if (body.publish) {
    p.version = nextVersion(p.version);
    p.updated_at = new Date().toISOString();
    p.published = p.rules.map((r) => ({ ...r }));
    if (p.kind === "built_in") {
      p.kind = "built_in_edited";
      p.kind_label = "Built-in · edited";
    }
  }
  return decorate(p);
}

export function listSuggestions(): RuleSuggestion[] {
  return state.suggestions;
}

function findSuggestion(id: string): RuleSuggestion {
  return state.suggestions.find((s) => s.id === id) ?? mockNotFound("Suggestion");
}

/** Accept (optionally edited): the rule joins the pack's draft; publishing applies it. */
export function acceptSuggestion(id: string, edited?: RuleInput): RuleSuggestion {
  const s = findSuggestion(id);
  if (s.status !== "pending") throw new ApiError({ title: "Conflict", status: 409, detail: "This suggestion was already decided" });
  const rule = edited ?? s.rule;
  validate([rule]);
  const p = find(s.pack_id);
  p.rules = [...p.rules, { ...rule, id: `${p.id}-s${++state.seq}`, from_suggestion: true }];
  s.status = "accepted";
  s.rule = rule;
  return s;
}

export function rejectSuggestion(id: string): RuleSuggestion {
  const s = findSuggestion(id);
  if (s.status !== "pending") throw new ApiError({ title: "Conflict", status: 409, detail: "This suggestion was already decided" });
  s.status = "rejected";
  return s;
}

export function createPack(input: NewPackInput): RulePack {
  if (!input.name.trim()) throw new ApiError({ title: "Invalid", status: 422, detail: "Give the pack a name" });
  const id = `rp-custom-${++state.seq}`;
  const p: StoredPack = {
    id, name: input.name.trim(), kind: "custom", kind_label: "Custom", version: "v1.0", updated_at: new Date().toISOString(),
    country: country(input.country_code), description: input.description.trim() || "Not stated", scope: input.scope, shipments_using: 0, rules: [], published: [],
  };
  state.packs = [...state.packs, p];
  return decorate(p);
}

export function listLibrary(): LibraryPack[] {
  return LIBRARY_SEEDS.map((l) => ({ id: l.id, name: l.name, country: l.country, description: l.description, rule_count: l.rules.length, added: state.packs.some((p) => p.id === `rp-${l.id}`) }));
}

export function addFromLibrary(libraryId: string): RulePack {
  const l = LIBRARY_SEEDS.find((x) => x.id === libraryId) ?? mockNotFound("Library pack");
  const id = `rp-${l.id}`;
  if (state.packs.some((p) => p.id === id)) throw new ApiError({ title: "Conflict", status: 409, detail: "This pack is already in your list" });
  const rules = withIds(id, toRuleInputs(l.rules));
  const p: StoredPack = {
    id, name: l.name, kind: "built_in", kind_label: "Built-in", version: "v1.0", updated_at: new Date().toISOString(),
    country: l.country, description: l.description, scope: l.scope, shipments_using: 0, rules, published: rules,
  };
  state.packs = [...state.packs, p];
  return decorate(p);
}

export function samples(): SampleShipment[] {
  return SAMPLE_SHIPMENTS;
}

export function defaultSampleFor(packId: string): string {
  return DEFAULT_SAMPLE[packId] ?? SAMPLE_SHIPMENTS[0].ref;
}

/** Deterministic: evaluates the pack's current (draft) rules against the sample. */
export function preview(packId: string, sampleRef: string, overrides: PreviewOverrides = {}): PreviewResult {
  const p = find(packId);
  const sample = SAMPLE_SHIPMENTS.find((s) => s.ref === sampleRef) ?? mockNotFound("Sample shipment");
  return previewRules(p.rules, applyOverrides(sample, overrides));
}
