/**
 * Typed filters for list pages (plan §5.1). A list declares its fields once; the filter builder, the URL, the
 * API query and the mock adapter's matching all come from that declaration.
 *
 *   const FIELDS: FilterField<ShipmentRow>[] = [
 *     { id: "status", label: t("status"), type: "enum", options: STATUS_OPTIONS, value: (r) => r.status },
 *     { id: "value", label: t("value"), type: "money", value: (r) => r.value.amount, param: "value" },
 *     { id: "declaration_no", label: "Export declaration", packTerm: "export_declaration", type: "text", … },
 *   ];
 */
import type { QueryValue } from "@/lib/api/core/config";
import type { Tone } from "@/lib/api/core/types";
import { dayKey, addDays } from "@/lib/dates";
import { compareDecimals, isDecimal } from "../decimal";

export type FieldType = "text" | "enum" | "number" | "money" | "date" | "boolean" | "ref" | "user";

export type Operator =
  | "contains"
  | "eq"
  | "neq"
  | "in"
  | "not_in"
  | "gt"
  | "gte"
  | "lt"
  | "lte"
  | "between"
  | "on"
  | "before"
  | "after"
  | "next_days"
  | "last_days"
  | "empty"
  | "not_empty"
  | "is_true"
  | "is_false";

export interface FilterOption {
  value: string;
  label: string;
  tone?: Tone;
  /** Small text after the label (a country code, a count). */
  hint?: string;
}

export interface FilterField<Row = unknown> {
  id: string;
  /** Shown in the builder and on the chip. For pack-aware fields, the neutral term (pack term wins when known). */
  label: string;
  type: FieldType;
  /** Fixed choices (`enum`, and `ref`/`user` when the set is small). */
  options?: FilterOption[];
  /** Async choices for `ref`/`user` fields (parties, users): called with what the person typed. */
  loadOptions?: (q: string) => Promise<FilterOption[]>;
  /** The row's value, for matching in mock adapters and client-side lists. */
  value?: (row: Row) => unknown;
  /** API query parameter (default: the id). */
  param?: string;
  /** Custom mapping to API params, when the endpoint's shape differs from the defaults. */
  toQuery?: (clause: FilterClause) => Record<string, QueryValue>;
  /** Restrict the operators offered. */
  operators?: Operator[];
  /** Country-pack term key ("export_declaration", "tax_id") whose label follows the workspace's pack. */
  packTerm?: string;
  /** Packs this field applies to (ISO country codes). Hidden when the workspace has none of them enabled. */
  packs?: string[];
  /** Group heading in the field picker ("Money", "Dates"…). */
  group?: string;
}

export interface FilterClause {
  field: string;
  op: Operator;
  values: string[];
}

export const OPERATORS_BY_TYPE: Record<FieldType, Operator[]> = {
  text: ["contains", "eq", "neq", "empty", "not_empty"],
  enum: ["in", "not_in", "empty", "not_empty"],
  number: ["eq", "gt", "gte", "lt", "lte", "between", "empty", "not_empty"],
  money: ["eq", "gt", "gte", "lt", "lte", "between", "empty", "not_empty"],
  date: ["on", "before", "after", "between", "next_days", "last_days", "empty", "not_empty"],
  boolean: ["is_true", "is_false"],
  ref: ["in", "not_in", "empty", "not_empty"],
  user: ["in", "not_in", "empty", "not_empty"],
};

export type Arity = 0 | 1 | 2 | "many";

export function arityOf(op: Operator): Arity {
  switch (op) {
    case "empty":
    case "not_empty":
    case "is_true":
    case "is_false":
      return 0;
    case "between":
      return 2;
    case "in":
    case "not_in":
      return "many";
    default:
      return 1;
  }
}

export function operatorsFor(field: FilterField<never> | FilterField<unknown>): Operator[] {
  return field.operators ?? OPERATORS_BY_TYPE[field.type];
}

export function defaultOperator(field: FilterField<unknown>): Operator {
  return operatorsFor(field)[0];
}

/** A clause is complete when it has as many values as its operator needs. */
export function isComplete(c: FilterClause): boolean {
  const a = arityOf(c.op);
  if (a === 0) return true;
  if (a === "many") return c.values.length > 0;
  return c.values.length >= a && c.values.slice(0, a).every((v) => v !== "");
}

// ---------- URL encoding ----------

const OPS = new Set<Operator>(Object.values(OPERATORS_BY_TYPE).flat());

/** `status:in:planning,in_transit` — values are URI-encoded so commas and colons inside them survive. */
export function encodeClause(c: FilterClause): string {
  return `${c.field}:${c.op}${c.values.length ? ":" + c.values.map(encodeURIComponent).join(",") : ""}`;
}

export function decodeClause(raw: string): FilterClause | null {
  const m = /^([A-Za-z0-9_.-]+):([a-z_]+)(?::(.*))?$/.exec(raw);
  if (!m || !OPS.has(m[2] as Operator)) return null;
  let values: string[] = [];
  try {
    values = m[3] ? m[3].split(",").map(decodeURIComponent) : [];
  } catch {
    return null;
  }
  const c: FilterClause = { field: m[1], op: m[2] as Operator, values };
  return isComplete(c) ? c : null;
}

// ---------- matching (mock adapters, client-side lists) ----------

function isEmptyValue(v: unknown): boolean {
  return v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);
}

function asText(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object" && v && "amount" in v) return String((v as { amount: unknown }).amount);
  return String(v);
}

function asList(v: unknown): string[] {
  return Array.isArray(v) ? v.map(asText) : isEmptyValue(v) ? [] : [asText(v)];
}

function numericCompare(a: string, b: string): number | null {
  if (!isDecimal(a) || !isDecimal(b)) return null;
  return compareDecimals(a, b);
}

/** YYYY-MM-DD of a row value: a date-only string stays as is; an instant becomes its tenant-time day. */
function dayOfValue(v: unknown): string | null {
  if (isEmptyValue(v)) return null;
  const s = asText(v);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const t = Date.parse(s);
  return Number.isNaN(t) ? null : dayKey(t);
}

export interface MatchContext {
  now?: number;
  /** The signed-in user's id: a `user` clause value of "me" matches it. */
  me?: string;
}

export function matchClause<Row>(row: Row, clause: FilterClause, field: FilterField<Row>, ctx: MatchContext = {}): boolean {
  const now = ctx.now ?? Date.now();
  const c = field.type === "user" && ctx.me ? { ...clause, values: clause.values.map((v) => (v === "me" ? ctx.me! : v)) } : clause;
  const raw = field.value ? field.value(row) : (row as Record<string, unknown>)[field.id];
  const [a = "", b = ""] = c.values;
  switch (c.op) {
    case "empty":
      return isEmptyValue(raw);
    case "not_empty":
      return !isEmptyValue(raw);
    case "is_true":
      return raw === true || raw === "true";
    case "is_false":
      return !(raw === true || raw === "true");
    case "in":
      return asList(raw).some((v) => c.values.includes(v));
    case "not_in":
      return !asList(raw).some((v) => c.values.includes(v));
    case "contains":
      return asText(raw).toLowerCase().includes(a.toLowerCase());
    case "eq":
      if (field.type === "number" || field.type === "money") return numericCompare(asText(raw), a) === 0;
      return asText(raw).toLowerCase() === a.toLowerCase();
    case "neq":
      return asText(raw).toLowerCase() !== a.toLowerCase();
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const cmp = numericCompare(asText(raw), a);
      if (cmp === null) return false;
      return c.op === "gt" ? cmp > 0 : c.op === "gte" ? cmp >= 0 : c.op === "lt" ? cmp < 0 : cmp <= 0;
    }
    case "between": {
      if (field.type === "date") {
        const d = dayOfValue(raw);
        return !!d && d >= a && d <= b;
      }
      const lo = numericCompare(asText(raw), a);
      const hi = numericCompare(asText(raw), b);
      return lo !== null && hi !== null && lo >= 0 && hi <= 0;
    }
    case "on":
      return dayOfValue(raw) === a;
    case "before": {
      const d = dayOfValue(raw);
      return !!d && d < a;
    }
    case "after": {
      const d = dayOfValue(raw);
      return !!d && d > a;
    }
    case "next_days":
    case "last_days": {
      const d = dayOfValue(raw);
      if (!d) return false;
      const today = dayKey(now);
      const n = Number.parseInt(a, 10) || 0;
      return c.op === "next_days" ? d >= today && d <= addDays(today, n) : d <= today && d >= addDays(today, -n);
    }
  }
}

export function matchAll<Row>(row: Row, clauses: readonly FilterClause[], fields: readonly FilterField<Row>[], ctx?: MatchContext): boolean {
  return clauses.every((c) => {
    const f = fields.find((x) => x.id === c.field);
    return !f || matchClause(row, c, f, ctx);
  });
}

// ---------- API query ----------

/**
 * Default mapping of clauses to query params, matching the backend's list conventions:
 * enum/ref `in` → repeated `status=a&status=b`; `not_in` → `status_not`; text → `param`; ranges → `_min`/`_max`,
 * dates → `_from`/`_to`; empty → `param_empty=true`. Fields with a different shape pass `toQuery`.
 */
export function clauseToQuery(c: FilterClause, field: FilterField<unknown> | undefined, now = Date.now()): Record<string, QueryValue> {
  if (field?.toQuery) return field.toQuery(c);
  const p = field?.param ?? c.field;
  const [a, b] = c.values;
  switch (c.op) {
    case "in":
      return { [p]: c.values };
    case "not_in":
      return { [`${p}_not`]: c.values };
    case "contains":
    case "eq":
    case "on":
      return field?.type === "date" && c.op === "on" ? { [`${p}_from`]: a, [`${p}_to`]: a } : { [p]: a };
    case "neq":
      return { [`${p}_not`]: a };
    case "gt":
    case "gte":
      return { [field?.type === "date" ? `${p}_from` : `${p}_min`]: a };
    case "lt":
    case "lte":
      return { [field?.type === "date" ? `${p}_to` : `${p}_max`]: a };
    case "before":
      return { [`${p}_to`]: addDays(a, -1) };
    case "after":
      return { [`${p}_from`]: addDays(a, 1) };
    case "between":
      return field?.type === "date" ? { [`${p}_from`]: a, [`${p}_to`]: b } : { [`${p}_min`]: a, [`${p}_max`]: b };
    case "next_days": {
      const today = dayKey(now);
      return { [`${p}_from`]: today, [`${p}_to`]: addDays(today, Number.parseInt(a, 10) || 0) };
    }
    case "last_days": {
      const today = dayKey(now);
      return { [`${p}_from`]: addDays(today, -(Number.parseInt(a, 10) || 0)), [`${p}_to`]: today };
    }
    case "empty":
      return { [`${p}_empty`]: true };
    case "not_empty":
      return { [`${p}_empty`]: false };
    case "is_true":
      return { [p]: true };
    case "is_false":
      return { [p]: false };
  }
}

/** Merge several clauses into one query; repeated `in` params on the same key are concatenated. */
export function clausesToQuery(clauses: readonly FilterClause[], fields: readonly FilterField<never>[] | readonly FilterField<unknown>[], now?: number): Record<string, QueryValue> {
  const out: Record<string, QueryValue> = {};
  for (const c of clauses) {
    const f = (fields as readonly FilterField<unknown>[]).find((x) => x.id === c.field);
    for (const [k, v] of Object.entries(clauseToQuery(c, f, now))) {
      const prev = out[k];
      out[k] = Array.isArray(prev) && Array.isArray(v) ? [...prev, ...v] : v;
    }
  }
  return out;
}
