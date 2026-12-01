/**
 * The document check, by hand (DOC-09, SHP-03f): compare the same value across a shipment's documents and its
 * records, field by field. `evaluate` is what a check run does (deterministic, works with AI off); `matrix` builds
 * the consistency view (columns = sources, rows = fields, cells = match/mismatch/missing); `reconcile` carries
 * people's decisions across runs the way the backend does (a fingerprint that is no longer found becomes `fixed`,
 * one found again after being fixed reopens, accepted/dismissed stay decided).
 */
import type { CheckOperator, ConsistencyCell, ConsistencyMatrix, ConsistencyRow, ConsistencySourceColumn, Discrepancy, Severity } from "../types";
import { decimalEquals, parseDecimal, withinTolerance } from "./decimal";
import { normalizeText } from "./fields";
import { SEVERITY_ORDER } from "./status";

export type CheckValue = string | string[] | null;

/** One source of values: the order/shipment record, or one current document. */
export interface CheckSource {
  /** "MASTER" (the records), or a document type code: "CI", "PL", "BL_DRAFT", "LC", "EXPORT_DECL"… */
  source: string;
  document_id: string | null;
  document_type_code: string | null;
  doc_number: string | null;
  values: Record<string, CheckValue>;
}

export interface CheckRuleDef {
  rule_key: string;
  rule_name: string;
  field_key: string;
  label: string;
  operator: CheckOperator;
  severity: Severity;
  /** The source the others are compared with. */
  reference: string;
  /** Sources compared with the reference; default every other source that has the field. */
  subjects?: string[];
  /** numeric_tolerance: allowed difference in percent of the reference (decimal string). */
  tolerance_pct?: string;
  /** presence: the subject must state the value. */
  required?: boolean;
  suggested_fix?: string;
  /** Skip the rule when this source exists (an order rule the LC's own rule replaces). */
  skip_when?: string;
}

/** Rules that apply to these sources: the reference exists and nothing replaces them. */
export function applicableRules(rules: readonly CheckRuleDef[], sources: readonly CheckSource[]): CheckRuleDef[] {
  const has = new Set(sources.map((s) => s.source));
  return rules.filter((r) => has.has(r.reference) && !(r.skip_when && has.has(r.skip_when)));
}

export interface CheckFinding {
  fingerprint: string;
  rule_key: string;
  rule_name: string;
  field_key: string;
  operator: CheckOperator;
  severity: Severity;
  reference_source: string;
  reference_value: CheckValue;
  subject_source: string;
  subject_value: CheckValue;
  subject_document_id: string | null;
  explanation: string;
  suggested_fix: string | null;
}

const asText = (v: CheckValue): string => (Array.isArray(v) ? v.join(", ") : (v ?? ""));
const isBlank = (v: CheckValue) => v === null || (Array.isArray(v) ? v.length === 0 : !v.trim());

function tokens(s: string): Set<string> {
  return new Set(normalizeText(s).split(" ").filter(Boolean));
}

/** Token overlap (Jaccard) for names and addresses that differ only in order or abbreviations. */
export function similarity(a: string, b: string): number {
  const x = tokens(a);
  const y = tokens(b);
  if (!x.size && !y.size) return 1;
  let inter = 0;
  for (const t of x) if (y.has(t)) inter++;
  return inter / (x.size + y.size - inter);
}

const FUZZY_MIN = 0.8;

/** Whether `subject` agrees with `reference` under the rule's operator. */
export function agrees(rule: Pick<CheckRuleDef, "operator" | "tolerance_pct">, reference: CheckValue, subject: CheckValue): boolean {
  if (isBlank(reference) && isBlank(subject)) return true;
  if (isBlank(reference) || isBlank(subject)) return false;
  const r = asText(reference);
  const s = asText(subject);
  switch (rule.operator) {
    case "exact":
      return r === s;
    case "normalized_text":
    case "lc_term":
    case "consistency":
      return normalizeText(r) === normalizeText(s);
    case "fuzzy_text":
      return similarity(r, s) >= FUZZY_MIN;
    case "numeric_tolerance":
      return rule.tolerance_pct ? withinTolerance(r, s, rule.tolerance_pct) : decimalEquals(r, s);
    case "as_set": {
      const a = new Set((Array.isArray(reference) ? reference : r.split(/[,;]/)).map((v) => normalizeText(v)).filter(Boolean));
      const b = new Set((Array.isArray(subject) ? subject : s.split(/[,;]/)).map((v) => normalizeText(v)).filter(Boolean));
      return a.size === b.size && [...a].every((v) => b.has(v));
    }
    case "date_order":
      // The subject's date must not be after the reference's (e.g. BL date ≤ LC latest shipment date).
      return s.slice(0, 10) <= r.slice(0, 10);
    case "presence":
      return true;
  }
}

export function fingerprint(rule_key: string, field_key: string, subject_source: string): string {
  return `${rule_key}|${field_key}|${subject_source}`;
}

function explain(rule: CheckRuleDef, ref: CheckValue, refSource: string, subj: CheckValue, subjSource: string): string {
  if (isBlank(subj)) return `${rule.label} is missing on the ${humanSource(subjSource)}; the ${humanSource(refSource)} says "${asText(ref)}".`;
  if (rule.operator === "date_order") return `${rule.label} on the ${humanSource(subjSource)} (${asText(subj)}) is after the ${humanSource(refSource)} (${asText(ref)}).`;
  if (rule.operator === "numeric_tolerance" && parseDecimal(asText(ref)) && parseDecimal(asText(subj))) {
    const tol = rule.tolerance_pct ? ` (tolerance ${rule.tolerance_pct}%)` : "";
    return `${rule.label} is ${asText(subj)} on the ${humanSource(subjSource)} but ${asText(ref)} on the ${humanSource(refSource)}${tol}.`;
  }
  return `${rule.label} on the ${humanSource(subjSource)} reads "${asText(subj)}"; the ${humanSource(refSource)} says "${asText(ref)}".`;
}

/** Source codes as the backend names them (copy.SOURCE_LABELS): "MASTER", "LC", "CI", "BL_DRAFT"… */
export const SOURCE_NAMES: Record<string, string> = {
  MASTER: "master data",
  BOOKING: "booking",
  LC: "letter of credit",
  PRESENTATION: "presentation",
  CI: "invoice",
  PI: "proforma invoice",
  PL: "packing list",
  SI: "shipping instructions",
  VGM: "VGM declaration",
  BL_DRAFT: "BL draft",
  BL: "bill of lading",
  AWB: "air waybill",
  COO: "certificate of origin",
  COO_PREF: "preferential origin certificate",
  INS: "insurance certificate",
  DGD: "DG declaration",
  SDS: "safety data sheet",
  EXPORT_DECL: "export declaration",
  IMPORT_DECL: "import declaration",
};

export function humanSource(source: string): string {
  return SOURCE_NAMES[source] ?? source.replace(/_/g, " ");
}

/** Run the rules over the sources. A source without the field is skipped unless the rule requires presence. */
export function evaluate(rules: readonly CheckRuleDef[], sources: readonly CheckSource[]): CheckFinding[] {
  const out: CheckFinding[] = [];
  for (const rule of applicableRules(rules, sources)) {
    const ref = sources.find((s) => s.source === rule.reference);
    if (!ref || !(rule.field_key in ref.values)) continue;
    const refValue = ref.values[rule.field_key];
    const subjects = sources.filter((s) => s.source !== rule.reference && (!rule.subjects || rule.subjects.includes(s.source)));
    for (const subj of subjects) {
      const has = rule.field_key in subj.values;
      if (!has && !(rule.operator === "presence" || rule.required)) continue;
      const value = has ? subj.values[rule.field_key] : null;
      const ok = rule.operator === "presence" ? !isBlank(value) : !(rule.required && isBlank(value)) && agrees(rule, refValue, value);
      if (ok) continue;
      out.push({
        fingerprint: fingerprint(rule.rule_key, rule.field_key, subj.source),
        rule_key: rule.rule_key,
        rule_name: rule.rule_name,
        field_key: rule.field_key,
        operator: rule.operator,
        severity: rule.severity,
        reference_source: rule.reference,
        reference_value: refValue,
        subject_source: subj.source,
        subject_value: value,
        subject_document_id: subj.document_id,
        explanation: explain(rule, refValue, rule.reference, value, subj.source),
        suggested_fix: rule.suggested_fix ?? (isBlank(value) ? null : `Change it to "${asText(refValue)}".`),
      });
    }
  }
  return out.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.rule_key.localeCompare(b.rule_key) || a.subject_source.localeCompare(b.subject_source));
}

export interface Reconciled<D> {
  /** Findings to insert (new fingerprints). */
  added: CheckFinding[];
  /** Existing rows whose status changes, with the new status. */
  changed: { row: D; status: Discrepancy["status"]; finding?: CheckFinding }[];
}

/**
 * Carry decisions across runs: new fingerprint → open; still found and open → unchanged; fixed but found again →
 * open; open and no longer found → fixed; accepted/dismissed → kept.
 */
export function reconcile<D extends Pick<Discrepancy, "fingerprint" | "status">>(existing: readonly D[], findings: readonly CheckFinding[]): Reconciled<D> {
  const byFp = new Map(existing.map((d) => [d.fingerprint, d]));
  const found = new Set(findings.map((f) => f.fingerprint));
  const added: CheckFinding[] = [];
  const changed: Reconciled<D>["changed"] = [];
  for (const f of findings) {
    const row = byFp.get(f.fingerprint);
    if (!row) added.push(f);
    else if (row.status === "fixed") changed.push({ row, status: "open", finding: f });
  }
  for (const row of existing) if (row.status === "open" && !found.has(row.fingerprint)) changed.push({ row, status: "fixed" });
  return { added, changed };
}

/** Blocking / warning / info counts of open discrepancies (the check-run header). */
export function countOpen(discrepancies: readonly Pick<Discrepancy, "status" | "severity">[]): Record<Severity, number> {
  const c: Record<Severity, number> = { blocking: 0, warning: 0, info: 0 };
  for (const d of discrepancies) if (d.status === "open") c[d.severity] += 1;
  return c;
}

/**
 * The consistency view: one row per field a rule compares, one column per source that has any of them. A cell is
 * `match` when it agrees with the row's reference, `missing` when the source doesn't state a value the rule
 * requires, `not_applicable` when the source doesn't carry that field.
 */
export function matrix(shipmentId: string, rules: readonly CheckRuleDef[], sources: readonly CheckSource[], discrepancies: readonly Discrepancy[] = [], checkRunId: string | null = null, now = new Date()): ConsistencyMatrix {
  const columns: ConsistencySourceColumn[] = sources.map((s) => ({ source: s.source, document_id: s.document_id, document_type_code: s.document_type_code, doc_number: s.doc_number }));
  const byField = new Map<string, CheckRuleDef[]>();
  for (const r of applicableRules(rules, sources)) byField.set(r.field_key, [...(byField.get(r.field_key) ?? []), r]);
  const rows: ConsistencyRow[] = [];
  for (const [field, fieldRules] of byField) {
    const rule = fieldRules[0];
    const ref = sources.find((s) => s.source === rule.reference);
    if (!sources.some((s) => field in s.values)) continue;
    const cells: Record<string, ConsistencyCell> = {};
    let state: ConsistencyRow["state"] = "match";
    let severity: Severity | null = null;
    for (const s of sources) {
      const has = field in s.values;
      const value = has ? s.values[field] : null;
      let cell: ConsistencyCell["state"];
      if (!has) cell = rule.required ? "missing" : "not_applicable";
      else if (s.source === rule.reference) cell = isBlank(value) ? "missing" : "match";
      else if (isBlank(value)) cell = "missing";
      else cell = ref && fieldRules.every((r) => agrees(r, ref.values[field] ?? null, value)) ? "match" : "mismatch";
      cells[s.source] = { value: has ? asText(value) || null : null, document_id: s.document_id, evidence_ref: s.document_id ? `${s.document_id}:${field}` : null, state: cell };
      if (cell === "mismatch") {
        state = "mismatch";
        const sev = fieldRules.reduce<Severity>((acc, r) => (SEVERITY_ORDER[r.severity] < SEVERITY_ORDER[acc] ? r.severity : acc), "info");
        severity = severity === null || SEVERITY_ORDER[sev] < SEVERITY_ORDER[severity] ? sev : severity;
      } else if (cell === "missing" && state === "match") state = "missing";
    }
    const ids = discrepancies.filter((d) => d.field_key === field && d.status === "open").map((d) => d.id);
    rows.push({ field_key: field, label: rule.label, reference: rule.reference, cells, state, discrepancy_ids: ids, severity });
  }
  const order = { mismatch: 0, missing: 1, match: 2 } as const;
  rows.sort((a, b) => order[a.state] - order[b.state] || a.label.localeCompare(b.label));
  const counts = { match: 0, mismatch: 0, missing: 0 };
  for (const r of rows) counts[r.state] += 1;
  return { shipment_id: shipmentId, check_run_id: checkRunId, computed_at: now.toISOString(), columns, rows, counts };
}
