"use client";

/**
 * RFQ-01 Supplier RFQs and comparison (P2). Not in openapi.json yet: the http adapter calls the paths API_PLAN
 * would give them and the mock keeps state in memory.
 *   MOCK: GET/POST /purchasing/rfqs · POST /purchasing/rfqs/{id}/quotes · POST /purchasing/rfqs/{id}/award
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { getApiMode } from "@/lib/api/core/config";
import { request } from "@/lib/api/core/http";
import { DAY, fromNow, mockResponse } from "@/lib/api/core/mock";
import { cmp, tryDec } from "@/lib/api/products/decimal";
import { conflict, fieldError, fixtureId, newId, notFound, nowIso, requirePermission } from "@/lib/api/products/mock-kit";
import { pid } from "@/lib/api/products/fixtures";
import { partyById, SUPPLIERS } from "@/lib/api/products/parties";
import { mockProduct } from "@/lib/api/products/mock";

export type RfqStatus = "draft" | "sent" | "quoted" | "awarded" | "closed";

export interface RfqQuote {
  id: string;
  supplier_id: string;
  supplier_name: string;
  supplier_country: string | null;
  unit_price: string;
  currency: string;
  lead_time_days: number | null;
  valid_until: string | null;
  incoterm: string | null;
  notes: string | null;
  received_at: string;
}

export interface Rfq {
  id: string;
  ref: string;
  status: RfqStatus;
  product_id: string;
  sku: string;
  product_name: string;
  quantity: string;
  unit: string;
  needed_by: string | null;
  supplier_ids: string[];
  quotes: RfqQuote[];
  awarded_quote_id: string | null;
  created_at: string;
  version: number;
}

export interface RfqCreate {
  product_id: string;
  quantity: string;
  unit: string;
  needed_by?: string | null;
  supplier_ids: string[];
}

export interface RfqQuoteIn {
  supplier_id: string;
  unit_price: string;
  currency: string;
  lead_time_days?: number | null;
  valid_until?: string | null;
  incoterm?: string | null;
  notes?: string | null;
}

/** Quotes ranked for comparison: cheapest in each currency first, then shortest lead time. */
export function rankQuotes(quotes: readonly RfqQuote[]): RfqQuote[] {
  return [...quotes].sort((a, b) => a.currency.localeCompare(b.currency) || cmp(a.unit_price, b.unit_price) || (a.lead_time_days ?? 999) - (b.lead_time_days ?? 999));
}

/** The best quote per currency (lowest price), for the "Best price" tag. */
export function bestQuoteIds(quotes: readonly RfqQuote[]): Set<string> {
  const best = new Map<string, RfqQuote>();
  for (const q of quotes) {
    const cur = best.get(q.currency);
    if (!cur || cmp(q.unit_price, cur.unit_price) < 0) best.set(q.currency, q);
  }
  return new Set([...best.values()].map((q) => q.id));
}

export function checkQuote(q: Partial<RfqQuoteIn>): { field: string; code: string } | null {
  if (!q.supplier_id) return { field: "supplier_id", code: "supplier_not_found" };
  const p = tryDec(q.unit_price ?? "");
  if (!p || cmp(p, 0) <= 0) return { field: "unit_price", code: "amount_positive" };
  if (!q.currency) return { field: "currency", code: "unknown_currency" };
  return null;
}

/* ---------------- mock ---------------- */

const K = 0x4c;
function quote(n: number, supplierN: number, price: string, currency: string, lead: number, extra: Partial<RfqQuote> = {}): RfqQuote {
  const s = SUPPLIERS[supplierN];
  return { id: fixtureId(K + 1, n), supplier_id: s.id, supplier_name: s.name, supplier_country: s.country, unit_price: price, currency, lead_time_days: lead, valid_until: fromNow(20 * DAY).slice(0, 10), incoterm: "EXW", notes: null, received_at: fromNow(-n * DAY), ...extra };
}

function fixtures(): Rfq[] {
  const p = (n: number) => mockProduct(pid(n));
  const mk = (n: number, productN: number, qty: string, unit: string, status: RfqStatus, suppliers: number[], quotes: RfqQuote[], awarded: string | null = null): Rfq => ({
    id: fixtureId(K, n),
    ref: `RFQ-26-${String(n).padStart(4, "0")}`,
    status,
    product_id: pid(productN),
    sku: p(productN)?.sku ?? "",
    product_name: p(productN)?.name ?? "",
    quantity: qty,
    unit,
    needed_by: fromNow((10 + n * 4) * DAY).slice(0, 10),
    supplier_ids: suppliers.map((i) => SUPPLIERS[i].id),
    quotes,
    awarded_quote_id: awarded,
    created_at: fromNow(-(n + 3) * DAY),
    version: 1,
  });
  return [
    mk(1, 1, "16000", "KGM", "quoted", [0, 5], [quote(1, 0, "1.08", "USD", 12), quote(2, 5, "0.99", "USD", 35, { incoterm: "FOB", notes: "Ningbo port, 2 weeks transit extra" })]),
    mk(2, 9, "4800", "MTK", "sent", [3], []),
    mk(3, 10, "120", "C62", "awarded", [4, 6], [quote(3, 4, "182.00", "EUR", 28), quote(4, 6, "14950.00", "INR", 18)], fixtureId(K + 1, 3)),
    mk(4, 5, "2000", "KGM", "draft", [1], []),
  ];
}

let rfqs: Rfq[] | null = null;
const store = () => (rfqs ??= fixtures());
export function resetRfqMock(): void {
  rfqs = null;
}

const mock = {
  list: async (): Promise<Rfq[]> => mockResponse(structuredClone(store())),
  create: async (b: RfqCreate): Promise<Rfq> => {
    requirePermission("trade:write");
    const p = mockProduct(b.product_id);
    if (!p) throw fieldError("product_id", "product_not_found", "product_not_found");
    if (!b.supplier_ids.length) throw fieldError("supplier_ids", "supplier_not_found", "supplier_not_found");
    const n = store().length + 1;
    const r: Rfq = { id: newId(K), ref: `RFQ-26-${String(n).padStart(4, "0")}`, status: "sent", product_id: p.id, sku: p.sku, product_name: p.name, quantity: b.quantity, unit: b.unit, needed_by: b.needed_by ?? null, supplier_ids: b.supplier_ids, quotes: [], awarded_quote_id: null, created_at: nowIso(), version: 1 };
    rfqs = [r, ...store()];
    return mockResponse(structuredClone(r));
  },
  addQuote: async (id: string, q: RfqQuoteIn): Promise<Rfq> => {
    requirePermission("trade:write");
    const r = store().find((x) => x.id === id);
    if (!r) throw notFound("RFQ");
    if (r.status === "awarded" || r.status === "closed") throw conflict("not_editable", "This RFQ is closed.");
    const s = partyById(q.supplier_id);
    const quoteRow: RfqQuote = { id: newId(K + 1), supplier_id: q.supplier_id, supplier_name: s?.name ?? "", supplier_country: s?.country ?? null, unit_price: q.unit_price, currency: q.currency, lead_time_days: q.lead_time_days ?? null, valid_until: q.valid_until ?? null, incoterm: q.incoterm ?? null, notes: q.notes ?? null, received_at: nowIso() };
    const next = { ...r, status: "quoted" as const, quotes: [...r.quotes.filter((x) => x.supplier_id !== q.supplier_id), quoteRow], version: r.version + 1 };
    rfqs = store().map((x) => (x.id === id ? next : x));
    return mockResponse(structuredClone(next));
  },
  award: async (id: string, quoteId: string): Promise<Rfq> => {
    requirePermission("trade:write");
    const r = store().find((x) => x.id === id);
    if (!r) throw notFound("RFQ");
    if (!r.quotes.some((q) => q.id === quoteId)) throw notFound("Quote");
    const next = { ...r, status: "awarded" as const, awarded_quote_id: quoteId, version: r.version + 1 };
    rfqs = store().map((x) => (x.id === id ? next : x));
    return mockResponse(structuredClone(next));
  },
};

const http = {
  // MOCK: GET /purchasing/rfqs not in openapi.json
  list: () => request<{ items: Rfq[] }>("/purchasing/rfqs").then((p) => p.items),
  // MOCK: POST /purchasing/rfqs not in openapi.json
  create: (b: RfqCreate) => request<Rfq>("/purchasing/rfqs", { method: "POST", body: b }),
  // MOCK: POST /purchasing/rfqs/{id}/quotes not in openapi.json
  addQuote: (id: string, q: RfqQuoteIn) => request<Rfq>(`/purchasing/rfqs/${encodeURIComponent(id)}/quotes`, { method: "POST", body: q }),
  // MOCK: POST /purchasing/rfqs/{id}/award not in openapi.json
  award: (id: string, quoteId: string) => request<Rfq>(`/purchasing/rfqs/${encodeURIComponent(id)}/award`, { method: "POST", body: { quote_id: quoteId } }),
};

export const rfqApi = () => (getApiMode() === "http" ? http : mock);
export const rfqKeys = { all: ["purchasing-rfqs"] as const };

export function useRfqs() {
  return useQuery({ queryKey: rfqKeys.all, queryFn: () => rfqApi().list() });
}

function useRfqMutation<V>(fn: (v: V) => Promise<Rfq>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSettled: () => client.invalidateQueries({ queryKey: rfqKeys.all }) });
}
export const useCreateRfq = () => useRfqMutation((b: RfqCreate) => rfqApi().create(b));
export const useAddRfqQuote = (id: string) => useRfqMutation((q: RfqQuoteIn) => rfqApi().addQuote(id, q));
export const useAwardRfq = (id: string) => useRfqMutation((quoteId: string) => rfqApi().award(id, quoteId));
