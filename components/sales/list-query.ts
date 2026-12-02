/**
 * The sales list endpoints filter on `status`, `customer_id` and `q` only (openapi `list_requirements`,
 * `list_quotations`, `list_sales_orders`). This sends those to the server and leaves the rest of the
 * typed filters (dates, money, sources…) to `list.apply()` on the loaded rows, so every filter works in
 * both modes and the server is never asked for a parameter it doesn't know.
 */
import type { FilterClause, FilterOption } from "@/components/patterns";
import { searchCustomers } from "@/lib/api/sales/directory";

export interface ServerListQuery {
  q?: string;
  status?: string[];
  customer_id?: string;
}

export function serverQuery(list: { q: string; clauses: FilterClause[] }): ServerListQuery {
  const out: ServerListQuery = {};
  if (list.q.trim()) out.q = list.q.trim();
  const status = list.clauses.find((c) => c.field === "status" && c.op === "in");
  if (status?.values.length) out.status = status.values;
  const buyer = list.clauses.find((c) => c.field === "buyer" && (c.op === "in" || c.op === "eq"));
  if (buyer?.values.length === 1) out.customer_id = buyer.values[0];
  return out;
}

/** Buyer options for the filter builder. */
export async function loadBuyerOptions(q: string): Promise<FilterOption[]> {
  const list = await searchCustomers(q);
  return list.map((c) => ({ value: c.id, label: c.name, hint: c.country }));
}
