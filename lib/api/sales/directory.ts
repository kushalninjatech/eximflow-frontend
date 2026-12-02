"use client";

/**
 * Buyers and products as the sales screens pick them (ENQ-02, QUO-02 lines, filters). Mock mode lists
 * the sales directory, so every id a screen picks is one the sales mocks know; http mode calls
 * `list_parties` (role customer) and `list_products`, `get_party` for a name by id.
 */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { callOp } from "@/lib/api/core/ops";
import { getApiMode } from "@/lib/api/core/config";
import { mockResponse } from "@/lib/api/core/mock";
import { CUSTOMERS, PRODUCTS, SUPPLIERS, customerById, productById, supplierById } from "./fixtures/directory";

export interface SalesCustomer {
  id: string;
  name: string;
  country: string;
  currency: string | null;
  credit_limit: string | null;
  payment_terms: string | null;
  port: string | null;
}

export interface SalesProduct {
  id: string;
  sku: string;
  name: string;
  unit: string;
  hs_code: string | null;
  packing: string | null;
}

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const hit = (q: string, ...xs: (string | null | undefined)[]) => !q.trim() || xs.some((x) => x && fold(x).includes(fold(q.trim())));

function mockCustomer(c: (typeof CUSTOMERS)[number]): SalesCustomer {
  return { id: c.id, name: c.name, country: c.country, currency: c.currency, credit_limit: c.credit_limit, payment_terms: c.payment_terms, port: c.port };
}

function mockProduct(p: (typeof PRODUCTS)[number]): SalesProduct {
  return { id: p.id, sku: p.sku, name: p.name, unit: p.unit, hs_code: p.hs_code, packing: p.packing };
}

export async function searchCustomers(q: string): Promise<SalesCustomer[]> {
  if (getApiMode() === "mock") return mockResponse(CUSTOMERS.filter((c) => hit(q, c.name, c.country, c.city)).map(mockCustomer));
  const page = await callOp("list_parties", { query: { q: q || undefined, role: "customer", limit: 25 } });
  const items = "items" in page ? page.items : [];
  return items.map((p) => ({
    id: p.id,
    name: p.display_name ?? p.legal_name,
    country: p.country,
    currency: p.default_currency,
    credit_limit: p.credit_limit_amount,
    payment_terms: null,
    port: null,
  }));
}

export async function searchProducts(q: string): Promise<SalesProduct[]> {
  if (getApiMode() === "mock") return mockResponse(PRODUCTS.filter((p) => hit(q, p.sku, p.name, p.hs_code)).map(mockProduct));
  const page = await callOp("list_products", { query: { q: q || undefined, limit: 25 } });
  const items = "items" in page ? page.items : [];
  return items.map((p) => ({ id: p.id, sku: p.sku, name: p.name, unit: p.unit, hs_code: p.hs_code, packing: p.default_packing }));
}

/** A product by exact SKU (pasted lines), from the mock directory; http resolves through search. */
export function productBySkuSync(sku: string): SalesProduct | null {
  if (getApiMode() !== "mock") return null;
  const p = PRODUCTS.find((x) => x.sku.toLowerCase() === sku.trim().toLowerCase());
  return p ? mockProduct(p) : null;
}

export function useSalesCustomers(q: string, opts: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: ["orders", "directory", "customers", q], queryFn: () => searchCustomers(q), placeholderData: keepPreviousData, staleTime: 60_000, enabled: opts.enabled ?? true });
}

export function useSalesProducts(q: string, opts: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: ["orders", "directory", "products", q], queryFn: () => searchProducts(q), placeholderData: keepPreviousData, staleTime: 60_000, enabled: opts.enabled ?? true });
}

/** Synchronous names for ids the mock knows (cards and chips); null in http mode (rows carry names). */
export function directoryName(kind: "customer" | "product" | "supplier", id: string | null | undefined): string | null {
  if (!id || getApiMode() !== "mock") return null;
  if (kind === "customer") return customerById(id)?.name ?? null;
  if (kind === "product") return productById(id)?.name ?? null;
  return supplierById(id)?.name ?? null;
}

/** Country of a buyer the mock knows (flags on chips). */
export function directoryCountry(id: string | null | undefined): string | null {
  if (!id || getApiMode() !== "mock") return null;
  return customerById(id)?.country ?? null;
}

export function directorySku(id: string | null | undefined): string | null {
  if (!id || getApiMode() !== "mock") return null;
  return productById(id)?.sku ?? null;
}

export function supplierName(id: string | null | undefined): string | null {
  return directoryName("supplier", id);
}

export { SUPPLIERS as MOCK_SUPPLIERS };

export interface BuyerContact {
  id: string;
  name: string;
  email: string | null;
}

/** Who at the buyer receives a quotation or proforma (send dialogs). */
export function useBuyerContacts(partyId: string | null | undefined) {
  return useQuery({
    queryKey: ["orders", "directory", "contacts", partyId],
    enabled: !!partyId,
    staleTime: 60_000,
    queryFn: async (): Promise<BuyerContact[]> => {
      if (getApiMode() === "mock") {
        const c = customerById(partyId);
        return mockResponse(c ? [{ id: c.contact.id, name: c.contact.name, email: c.contact.email }] : []);
      }
      const list = await callOp("list_contacts", { path: { party_id: partyId as string } });
      const items = (Array.isArray(list) ? list : []) as { id: string; name: string; email: string | null }[];
      return items.map((x) => ({ id: x.id, name: x.name, email: x.email ?? null }));
    },
  });
}
