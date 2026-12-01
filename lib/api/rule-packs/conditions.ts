/**
 * The rule language for document requirements, evaluated deterministically (no AI at runtime:
 * required documents come only from the rule engine, backend ADR 0003).
 *
 *   always
 *   UN class = 3
 *   UN class in (3, 8)
 *   destination in EU
 *   port = DEHAM and UN class = 3
 *   steel product                      ← a flag set on the shipment
 */
import type { PreviewOverrides, PreviewResult, Rule, SampleShipment } from "./types";

export const FIELDS = ["UN class", "packing group", "destination", "port", "container", "payment", "incoterm", "product", "buyer", "HS"] as const;

const FIELD_KEYS = new Map(FIELDS.map((f) => [norm(f), f]));

export type Clause =
  | { kind: "eq"; field: string; values: string[]; text: string }
  | { kind: "in"; field: string; values: string[]; text: string }
  | { kind: "flag"; flag: string; text: string };

export type Parsed = { ok: true; clauses: Clause[] } | { ok: false; error: string };

function norm(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

export function parseCondition(input: string): Parsed {
  const text = input.trim();
  if (!text) return { ok: false, error: "Write a condition, or “always”." };
  if (norm(text) === "always") return { ok: true, clauses: [] };
  const clauses: Clause[] = [];
  for (const part of text.split(/\s+and\s+/i)) {
    const p = part.trim();
    if (!p) return { ok: false, error: "There is an empty part around “and”." };
    const m = /^(.+?)\s+(in)\s+(.+)$/i.exec(p) ?? /^(.+?)\s*(=)\s*(.*)$/.exec(p);
    if (!m) {
      clauses.push({ kind: "flag", flag: norm(p), text: p });
      continue;
    }
    const field = FIELD_KEYS.get(norm(m[1]));
    if (!field) return { ok: false, error: `“${m[1].trim()}” isn’t a field. Use one of: ${FIELDS.join(", ")}.` };
    const raw = m[3].trim();
    const values = raw.replace(/^\(/, "").replace(/\)$/, "").split(",").map((v) => v.trim()).filter(Boolean);
    if (values.length === 0) return { ok: false, error: `Give a value for ${field}.` };
    const kind = m[2] === "=" ? "eq" : "in";
    if (kind === "eq" && values.length > 1) return { ok: false, error: `Use “${field} in (…)” for more than one value.` };
    clauses.push({ kind, field, values, text: p });
  }
  return { ok: true, clauses };
}

/** `attr` matches `want` exactly, or as a leading word sequence ("LC 60" matches "LC"). */
function valueMatches(attr: string, want: string): boolean {
  const a = norm(attr);
  const w = norm(want);
  return a === w || a.startsWith(w + " ");
}

export function clauseHolds(c: Clause, s: SampleShipment): boolean {
  if (c.kind === "flag") return s.flags.some((f) => norm(f) === c.flag);
  const attrs = s.attributes[c.field] ?? [];
  return c.values.some((v) => attrs.some((a) => valueMatches(a, v)));
}

/** First clause that fails, or null when the condition applies. Invalid conditions never apply. */
export function unmetClause(condition: string, s: SampleShipment): { unmet: string | null; error?: string } {
  const parsed = parseCondition(condition);
  if (!parsed.ok) return { unmet: condition, error: parsed.error };
  const failed = parsed.clauses.find((c) => !clauseHolds(c, s));
  return { unmet: failed ? failed.text : null };
}

export function applyOverrides(s: SampleShipment, o: PreviewOverrides): SampleShipment {
  const attributes = { ...s.attributes };
  if (o.payment) attributes.payment = [o.payment];
  if (o.container) attributes.container = [o.container];
  return { ...s, attributes };
}

/** Which documents a shipment needs under these rules, and why the others don't apply. */
export function previewRules(rules: Rule[], sample: SampleShipment): PreviewResult {
  const required: PreviewResult["required"] = [];
  const skipped: PreviewResult["skipped"] = [];
  for (const rule of rules) {
    const { unmet, error } = unmetClause(rule.condition, sample);
    if (error) skipped.push({ rule, reason: `Condition can’t be read: ${error}` });
    else if (unmet) skipped.push({ rule, reason: `Not met: ${unmet}` });
    else required.push({ rule });
  }
  return {
    sample,
    required,
    skipped,
    blocks: required.filter((r) => r.rule.if_missing === "blocks").length,
    warns: required.filter((r) => r.rule.if_missing === "warns").length,
  };
}

/** "v3.2" → "v3.3" */
export function nextVersion(v: string): string {
  const m = /^v(\d+)\.(\d+)$/.exec(v);
  return m ? `v${m[1]}.${Number(m[2]) + 1}` : v;
}
