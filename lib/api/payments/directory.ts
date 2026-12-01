"use client";

/**
 * Thin reads the money forms need from other domains (customers, vendors, sales orders, shipments, the workspace's
 * bank accounts). Http: the owning domain's list operation through the typed client. Mock: the money mock's own
 * synthetic directory, so ids line up with the money mock database. Screens use the hooks only.
 */
import { useQuery } from "@tanstack/react-query";
import { callOp } from "@/lib/api/core/ops";
import { mocked, switchable } from "./adapter";
import * as dir from "./mock/directory";

export interface DirParty {
  id: string;
  name: string;
  country: string | null;
}

export interface DirOrder {
  id: string;
  ref: string;
  customer_id: string;
  currency: string;
  total: string | null;
  payment_terms_days: number | null;
}

export interface DirShipment {
  id: string;
  ref: string;
  customer_id: string | null;
  customer_name: string | null;
}

export interface DirBankAccount {
  id: string;
  name: string;
  currency: string;
}

export interface MoneyDirectoryApi {
  customers(): Promise<DirParty[]>;
  vendors(): Promise<DirParty[]>;
  salesOrders(): Promise<DirOrder[]>;
  shipments(): Promise<DirShipment[]>;
  bankAccounts(): Promise<DirBankAccount[]>;
}

const mock: MoneyDirectoryApi = {
  customers: () => mocked(() => dir.CUSTOMERS.map((c) => ({ id: c.id, name: c.name, country: c.country }))),
  vendors: () => mocked(() => dir.VENDORS.map((v) => ({ id: v.id, name: v.name, country: v.country }))),
  salesOrders: () => mocked(() => dir.SALES_ORDERS.map((o) => ({ id: o.id, ref: o.ref, customer_id: o.customer_id, currency: o.currency, total: o.total, payment_terms_days: o.payment_terms_days }))),
  shipments: () =>
    mocked(() =>
      dir.SHIPMENTS.map((s) => ({ id: s.id, ref: s.ref, customer_id: s.customer_id, customer_name: dir.customer(s.customer_id)?.name ?? null })),
    ),
  bankAccounts: () => mocked(() => dir.BANK_ACCOUNTS.map((b) => ({ ...b }))),
};

const VENDOR_ROLES = new Set(["supplier", "shipping_line", "freight_forwarder", "customs_broker", "certifying_body", "inspection_agency", "bank", "insurer", "trucker", "other"]);
const party = (p: { id: string; legal_name: string; display_name: string | null; country: string }): DirParty => ({ id: p.id, name: p.display_name || p.legal_name, country: p.country });
const items = <T,>(r: unknown): T[] => ((r as { items?: T[] }).items ?? []) as T[];

const http: MoneyDirectoryApi = {
  customers: async () => items<Parameters<typeof party>[0]>(await callOp("list_parties", { query: { role: "customer", limit: 200 } })).map(party),
  vendors: async () =>
    items<Parameters<typeof party>[0] & { roles: string[] }>(await callOp("list_parties", { query: { limit: 200 } }))
      .filter((p) => p.roles.some((r) => VENDOR_ROLES.has(r)))
      .map(party),
  salesOrders: async () =>
    items<{ id: string; ref: string | null; customer_id: string; currency: string; total_amount: string | null; payment_terms_days?: number | null }>(
      await callOp("list_sales_orders", { query: { limit: 200 } }),
    ).map((o) => ({ id: o.id, ref: o.ref ?? o.id, customer_id: o.customer_id, currency: o.currency, total: o.total_amount, payment_terms_days: o.payment_terms_days ?? null })),
  shipments: async () =>
    items<{ id: string; ref: string; customer_id: string | null; customer_name: string | null }>(await callOp("list_shipments", { query: { limit: 200 } })).map((s) => ({
      id: s.id,
      ref: s.ref,
      customer_id: s.customer_id,
      customer_name: s.customer_name,
    })),
  bankAccounts: async () =>
    items<{ id: string; label: string; bank_name: string; currency: string }>(await callOp("list_bank_accounts", { query: { limit: 200 } })).map((b) => ({ id: b.id, name: b.label || b.bank_name, currency: b.currency })),
};

export const moneyDirectory: MoneyDirectoryApi = switchable({ mock, http });

const STALE = 5 * 60_000;
export const useCustomers = () => useQuery({ queryKey: ["money", "directory", "customers"], queryFn: () => moneyDirectory.customers(), staleTime: STALE });
export const useVendors = () => useQuery({ queryKey: ["money", "directory", "vendors"], queryFn: () => moneyDirectory.vendors(), staleTime: STALE });
export const useSalesOrdersToInvoice = () => useQuery({ queryKey: ["money", "directory", "orders"], queryFn: () => moneyDirectory.salesOrders(), staleTime: STALE });
export const useShipmentRefs = () => useQuery({ queryKey: ["money", "directory", "shipments"], queryFn: () => moneyDirectory.shipments(), staleTime: STALE });
export const useBankAccounts = () => useQuery({ queryKey: ["money", "directory", "bank-accounts"], queryFn: () => moneyDirectory.bankAccounts(), staleTime: STALE });
