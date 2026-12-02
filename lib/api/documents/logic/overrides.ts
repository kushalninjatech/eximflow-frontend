/**
 * Changing the data behind a generated document by hand (DOC-04). A port of the backend's
 * `app/services/compose/overrides.py` (ADR 0095), so the editor can tell a person *before* saving which values
 * can't be changed here, and the mock adapter refuses the same writes the API refuses.
 *
 * The data is the document's context as JSON. A person's changes are a map of dotted paths
 * (`master.lines.0.marks`, `master.payment_terms`, `doc_date`) to JSON values over what master data said:
 * - a path must already exist (a null field counts; an index past the end of a list does not);
 * - identity, our own company and bank, the LC terms, every amount and the currency, and record ids are never
 *   changed here (a changed account on an invoice is how payment fraud works; fix the order so every document
 *   agrees);
 * - values other documents also print may change: the document check then reports the mismatch.
 */
import type { Json } from "../types";

export const PATH_RE = /^[a-z_][a-z0-9_]*(\.[a-z0-9_]+)*$/;
export const MAX_OVERRIDES = 200;

/** Whole-segment prefixes that are never changed through the data editor. */
export const DENIED_PREFIXES: readonly string[] = [
  "doc_type",
  "doc_number",
  "master.subject",
  "master.trade_direction",
  "master.seller",
  "master.letterhead_lines",
  "master.bank",
  "master.signatory",
  "master.lc",
  "master.currency",
  "master.totals",
  "master.pi_number",
];

/** Last segments that are never changed, wherever they appear. */
export const DENIED_LEAVES: ReadonlySet<string> = new Set(["id", "unit_price", "amount", "discount", "membership_id"]);

export type OverrideErrorCode = "override_path" | "override_unknown" | "override_invalid" | "override_too_many";

export class OverrideError extends Error {
  constructor(
    readonly code: OverrideErrorCode,
    readonly paths: string[],
  ) {
    super(`${code}: ${paths.join(", ")}`);
    this.name = "OverrideError";
  }
}

export interface Change {
  path: string;
  old: Json | undefined;
  new: Json | undefined;
}

/** Whether a person may change the value at `path` here (DOC-04 shows the others read-only with a reason). */
export function allowed(path: string): boolean {
  if (!PATH_RE.test(path)) return false;
  const segments = path.split(".");
  if (DENIED_LEAVES.has(segments[segments.length - 1])) return false;
  return !DENIED_PREFIXES.some((p) => path === p || path.startsWith(`${p}.`));
}

/** Why a path is read-only in the editor, as a catalogue key under `editor.locked.*`, or null when editable. */
export function lockReason(path: string): "identity" | "company" | "bank" | "lc" | "money" | "record" | "invalid" | null {
  if (allowed(path)) return null;
  if (!PATH_RE.test(path)) return "invalid";
  const leaf = path.split(".").pop() ?? "";
  if (path.startsWith("master.bank")) return "bank";
  if (path.startsWith("master.lc")) return "lc";
  if (path.startsWith("master.seller") || path.startsWith("master.letterhead_lines") || path.startsWith("master.signatory")) return "company";
  if (path.startsWith("master.totals") || path.startsWith("master.currency") || ["unit_price", "amount", "discount"].includes(leaf)) return "money";
  if (leaf === "id" || leaf === "membership_id") return "record";
  return "identity";
}

type Container = { [key: string]: Json } | Json[];

function walk(data: Json | undefined, path: string): [Container, string | number] | null {
  let node: Json | undefined = data;
  const segments = path.split(".");
  for (let i = 0; i < segments.length; i++) {
    const segment = segments[i];
    const last = i === segments.length - 1;
    if (Array.isArray(node)) {
      if (!/^\d+$/.test(segment) || Number(segment) >= node.length) return null;
      if (last) return [node, Number(segment)];
      node = node[Number(segment)];
    } else if (node !== null && typeof node === "object") {
      if (!Object.prototype.hasOwnProperty.call(node, segment)) return null;
      if (last) return [node, segment];
      node = node[segment];
    } else {
      return null;
    }
  }
  return null;
}

export function exists(data: Json | undefined, path: string): boolean {
  return walk(data, path) !== null;
}

export function valueAt(data: Json | undefined, path: string): Json | undefined {
  const found = walk(data, path);
  if (!found) return undefined;
  const [container, key] = found;
  return (container as Record<string | number, Json>)[key];
}

const clone = <T>(v: T): T => (v === undefined ? v : (structuredClone(v) as T));

/** `base` with every override set; throws `OverrideError` for a refused or unknown path. */
export function apply(base: Record<string, Json>, overrides: Record<string, Json>): Record<string, Json> {
  const paths = Object.keys(overrides);
  if (paths.length > MAX_OVERRIDES) throw new OverrideError("override_too_many", paths.slice(MAX_OVERRIDES));
  const refused = paths.filter((p) => !allowed(p)).sort();
  if (refused.length) throw new OverrideError("override_path", refused);
  const out = clone(base);
  const unknown: string[] = [];
  for (const path of [...paths].sort()) {
    const found = walk(out, path);
    if (!found) {
      unknown.push(path);
      continue;
    }
    const [container, key] = found;
    (container as Record<string | number, Json>)[key] = clone(overrides[path]);
  }
  if (unknown.length) throw new OverrideError("override_unknown", unknown);
  return out;
}

/** Overrides that still apply to new master data (a revision), and the paths that no longer exist. */
export function carried(base: Record<string, Json>, overrides: Record<string, Json>): { kept: Record<string, Json>; dropped: string[] } {
  const kept: Record<string, Json> = {};
  for (const [p, v] of Object.entries(overrides)) if (allowed(p) && exists(base, p)) kept[p] = v;
  const dropped = Object.keys(overrides)
    .filter((p) => !(p in kept))
    .sort();
  return { kept, dropped };
}

export function jsonEqual(a: Json | undefined, b: Json | undefined): boolean {
  if (a === b) return true;
  if (a === undefined || b === undefined || a === null || b === null) return false;
  if (typeof a !== typeof b) return false;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((v, i) => jsonEqual(v, b[i]));
  if (typeof a === "object") {
    if (Array.isArray(b) || typeof b !== "object") return false;
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && jsonEqual(a[k], b[k]));
  }
  return false;
}

/** old → new at each path whose value differs between two contexts. */
export function changes(before: Json, after: Json, paths: Iterable<string>): Change[] {
  const out: Change[] = [];
  for (const path of [...new Set(paths)].sort()) {
    const o = exists(before, path) ? valueAt(before, path) : null;
    const n = exists(after, path) ? valueAt(after, path) : null;
    if (!jsonEqual(o, n)) out.push({ path, old: o, new: n });
  }
  return out;
}

const isContainer = (v: Json): v is Container => v !== null && typeof v === "object";

/** Every leaf by path; a list of plain values (address lines) is one leaf. */
export function flatten(data: Json, prefix = ""): Record<string, Json> {
  const out: Record<string, Json> = {};
  const key = (k: string | number) => (prefix ? `${prefix}.${k}` : String(k));
  if (data !== null && typeof data === "object" && !Array.isArray(data)) {
    for (const [k, v] of Object.entries(data)) Object.assign(out, flatten(v, key(k)));
  } else if (Array.isArray(data) && data.some(isContainer)) {
    data.forEach((v, i) => Object.assign(out, flatten(v, key(i))));
  } else {
    out[prefix] = data;
  }
  return out;
}

/** Field-level differences between two versions' data (DOC-08). */
export function diff(before: Json, after: Json): Change[] {
  const o = flatten(before);
  const n = flatten(after);
  return [...new Set([...Object.keys(o), ...Object.keys(n)])]
    .sort()
    .filter((p) => !jsonEqual(o[p], n[p]))
    .map((path) => ({ path, old: o[path] ?? null, new: n[path] ?? null }));
}

/** The override map after a person edits one value: setting it back to master data removes the override. */
export function withOverride(base: Record<string, Json>, overrides: Record<string, Json>, path: string, value: Json): Record<string, Json> {
  const next = { ...overrides };
  if (jsonEqual(valueAt(base, path), value)) delete next[path];
  else next[path] = value;
  return next;
}

/** Overrides minus one path ("Back to master data"). */
export function withoutOverride(overrides: Record<string, Json>, path: string): Record<string, Json> {
  const next = { ...overrides };
  delete next[path];
  return next;
}

/**
 * A readable label for a data path, as the backend's `_label` makes them: `master.lines.0.marks` → "Line 1 · Marks",
 * `master.consignee_lines` → "Consignee lines". Screens may replace it with a catalogue label.
 */
export function pathLabel(path: string): string {
  const parts = path.split(".").filter((p) => p !== "master");
  const words: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (/^\d+$/.test(p)) {
      const parent = parts[i - 1] ?? "";
      const noun = parent === "lines" ? "Line" : parent === "containers" ? "Container" : parent === "packages" ? "Package" : "Item";
      words[words.length - 1] = `${noun} ${Number(p) + 1}`;
      continue;
    }
    const w = p.replace(/_/g, " ");
    words.push(w.charAt(0).toUpperCase() + w.slice(1));
  }
  return words.join(" · ");
}
