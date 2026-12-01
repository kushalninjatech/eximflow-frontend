/**
 * Grouping and totals for DataTable, in exact decimals. Footer totals use each row's base-currency amount when the
 * column provides one ("Total in USD"); otherwise money is summed per currency and shown as a list when mixed.
 */
import type { Money } from "@/lib/api/core/types";
import { addDec, decToString, minorUnits, toDec, ZERO, type Dec } from "../decimal";

export type TotalValue =
  | { kind: "money"; amount: string; currency: string; base: boolean }
  | { kind: "mixed"; parts: Money[] }
  | { kind: "number"; value: string }
  | { kind: "none" };

export interface Summable<Row> {
  id: string;
  /** Sum this column in group headers and the footer. */
  sum?: boolean;
  money?: (row: Row) => Money | null | undefined;
  /** The row's amount in the workspace's base currency (from the API: `value_base`). Preferred for totals. */
  base?: (row: Row) => Money | null | undefined;
  value?: (row: Row) => unknown;
}

export function sumMoneyList(list: readonly (Money | null | undefined)[]): Money[] {
  const by = new Map<string, Dec>();
  for (const m of list) {
    if (!m) continue;
    const d = toDec(m.amount);
    if (!d) continue;
    by.set(m.currency, addDec(by.get(m.currency) ?? ZERO, d));
  }
  return [...by.entries()].map(([currency, d]) => ({ currency, amount: decToString(d, minorUnits(currency)) }));
}

export function totalFor<Row>(rows: readonly Row[], col: Summable<Row>): TotalValue {
  if (!col.sum) return { kind: "none" };
  if (col.base) {
    const bases = rows.map((r) => col.base!(r));
    const parts = sumMoneyList(bases);
    // All rows carry a base amount in one currency: the honest total.
    if (parts.length === 1 && bases.every(Boolean)) return { kind: "money", amount: parts[0].amount, currency: parts[0].currency, base: true };
  }
  if (col.money) {
    const parts = sumMoneyList(rows.map((r) => col.money!(r)));
    if (parts.length === 0) return { kind: "none" };
    if (parts.length === 1) return { kind: "money", amount: parts[0].amount, currency: parts[0].currency, base: false };
    return { kind: "mixed", parts };
  }
  const get = col.value ?? ((r: Row) => (r as Record<string, unknown>)[col.id]);
  let total = ZERO;
  let any = false;
  for (const r of rows) {
    const v = get(r);
    const d = toDec(typeof v === "number" ? String(v) : typeof v === "string" ? v : null);
    if (d) {
      total = addDec(total, d);
      any = true;
    }
  }
  return any ? { kind: "number", value: decToString(total) } : { kind: "none" };
}

export function totalsFor<Row>(rows: readonly Row[], cols: readonly Summable<Row>[]): Record<string, TotalValue> {
  const out: Record<string, TotalValue> = {};
  for (const c of cols) if (c.sum) out[c.id] = totalFor(rows, c);
  return out;
}

export interface GroupDef<Row> {
  id: string;
  label: string;
  /** Group key for a row (null → "Not stated"). */
  value: (row: Row) => string | null | undefined;
  /** Label for a key (status labels, party names). Defaults to the key. */
  labelOf?: (key: string, sample: Row) => string;
  /** Fixed order of keys (statuses in workflow order); others follow in order of appearance. */
  order?: readonly string[];
}

export interface RowGroup<Row> {
  key: string;
  label: string;
  rows: Row[];
}

export const NO_GROUP_KEY = "__none__";

export function groupRows<Row>(rows: readonly Row[], def: GroupDef<Row>, notStated = "Not stated"): RowGroup<Row>[] {
  const map = new Map<string, RowGroup<Row>>();
  for (const r of rows) {
    const k = def.value(r) ?? NO_GROUP_KEY;
    let g = map.get(k);
    if (!g) {
      g = { key: k, label: k === NO_GROUP_KEY ? notStated : def.labelOf ? def.labelOf(k, r) : k, rows: [] };
      map.set(k, g);
    }
    g.rows.push(r);
  }
  const groups = [...map.values()];
  if (def.order) {
    const idx = (k: string) => {
      const i = def.order!.indexOf(k);
      return i < 0 ? Number.MAX_SAFE_INTEGER : i;
    };
    groups.sort((a, b) => idx(a.key) - idx(b.key) || (a.key === NO_GROUP_KEY ? 1 : b.key === NO_GROUP_KEY ? -1 : 0));
  } else {
    groups.sort((a, b) => (a.key === NO_GROUP_KEY ? 1 : b.key === NO_GROUP_KEY ? -1 : 0));
  }
  return groups;
}
