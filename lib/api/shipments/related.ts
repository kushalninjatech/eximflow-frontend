"use client";

/**
 * Thin reads of records other modules own, filtered by shipment, for the shipment's tabs: customs (SHP-03g),
 * money (SHP-03i), realisation and incentives (SHP-03j) and documents (SHP-03f). They call those modules' list
 * endpoints (`?shipment_id=`); the tabs show a summary and link out to the module pages for any change.
 *
 * Keys live under the owning domain (`["invoices", "shipment", id]`), so that module's live events refresh them.
 */
import { useQuery } from "@tanstack/react-query";
import { shipmentsApi } from "./client";
import { shipmentsKeys } from "./keys";
import { dec } from "./logic";
import type { CustomsDeclaration, Incentive, Invoice, Realisation, ShipmentCost, ShipmentDocument } from "./types";

const on = (id: string | null | undefined, enabled = true) => enabled && !!id;

export function useShipmentCustomsDeclarations(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: shipmentsKeys.declarations(id), queryFn: ({ signal }) => shipmentsApi.customsDeclarations(id, { signal }), enabled: on(id, options.enabled) });
}

/** The customs job (broker, checklist versions, charges). Before the first save `exists` is false, version 0. */
export function useShipmentCustomsJob(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: shipmentsKeys.part(id, "customs-job"), queryFn: ({ signal }) => shipmentsApi.customsJob(id, { signal }), enabled: on(id, options.enabled) });
}

export function useShipmentInvoices(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: shipmentsKeys.invoices(id), queryFn: ({ signal }) => shipmentsApi.invoices(id, { signal }), enabled: on(id, options.enabled) });
}

export function useShipmentRealisations(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: shipmentsKeys.realisations(id), queryFn: ({ signal }) => shipmentsApi.realisations(id, { signal }), enabled: on(id, options.enabled) });
}

export function useShipmentIncentives(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: shipmentsKeys.incentives(id), queryFn: ({ signal }) => shipmentsApi.incentives(id, { signal }), enabled: on(id, options.enabled) });
}

export function useShipmentDocuments(id: string, options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: shipmentsKeys.documents(id), queryFn: ({ signal }) => shipmentsApi.documents(id, { signal }), enabled: on(id, options.enabled) });
}

/* ---------------- pure summaries the tabs show ---------------- */

export interface MoneyTabVM {
  /** False when the person's role can't see amounts (show "Hidden for your role"). */
  visible: boolean;
  invoiced: { amount: string; currency: string }[];
  settled: { amount: string; currency: string }[];
  outstanding: { amount: string; currency: string }[];
  overdue: Invoice[];
  /** Costed vs actual per currency, and the margin in the base currency where every amount has a rate. */
  costs: { costed: { amount: string; currency: string }[]; actual: { amount: string; currency: string }[] };
}

export function moneyTab(invoices: readonly Invoice[], costs: readonly ShipmentCost[] = []): MoneyTabVM {
  const live = invoices.filter((i) => i.status !== "cancelled" && i.status !== "draft");
  const visible = live.every((i) => i.amounts_visible);
  const t = (pick: (i: Invoice) => string | null) => (visible ? dec.totalsByCurrency(live, (i) => ({ amount: pick(i), currency: i.currency })) : []);
  return {
    visible,
    invoiced: t((i) => i.total_amount),
    settled: t((i) => i.settled_amount),
    outstanding: t((i) => i.outstanding_amount),
    overdue: live.filter((i) => i.days_overdue > 0 && i.status !== "paid"),
    costs: {
      costed: dec.totalsByCurrency(costs, (c) => c.costed),
      actual: dec.totalsByCurrency(costs, (c) => c.actual),
    },
  };
}

/**
 * Margin in the base currency: cargo value × its rate − every cost converted at its rate (base-currency costs
 * need none). Null when any amount lacks a rate: no rate is ever assumed.
 */
export function marginInBase(value: { amount: string; currency: string; rate: string | null } | null, costs: readonly ShipmentCost[], base: string, which: "costed" | "actual"): string | null {
  if (!value) return null;
  const inBase = (amount: string, currency: string, rate: string | null) => (currency === base ? amount : rate ? dec.mul(amount, rate) : null);
  const v = inBase(value.amount, value.currency, value.rate);
  if (v === null) return null;
  let total = v;
  for (const c of costs) {
    const m = c[which];
    if (!m) continue;
    const b = inBase(m.amount, m.currency, c.fx_rate);
    if (b === null) return null;
    total = dec.sub(total, b);
  }
  return dec.roundMoney(total, base);
}

export interface ComplianceTabVM {
  realisation: { open: number; complete: number; nextDeadline: string | null; deadlinePassed: boolean };
  incentives: { open: number; expected: { amount: string; currency: string }[]; received: { amount: string; currency: string }[]; blocked: Incentive[] };
}

export function complianceTab(realisations: readonly Realisation[], incentives: readonly Incentive[]): ComplianceTabVM {
  const open = realisations.filter((r) => r.status === "open");
  const deadlines = open.map((r) => r.deadline).filter((d): d is string => !!d).sort();
  return {
    realisation: { open: open.length, complete: realisations.filter((r) => r.status === "complete").length, nextDeadline: deadlines[0] ?? null, deadlinePassed: open.some((r) => r.deadline_passed) },
    incentives: {
      open: incentives.filter((i) => ["eligible", "blocked", "claimed", "sanctioned"].includes(i.status)).length,
      expected: dec.totalsByCurrency(incentives, (i) => ({ amount: i.expected_amount, currency: i.currency })),
      received: dec.totalsByCurrency(incentives, (i) => ({ amount: i.received_amount, currency: i.currency })),
      blocked: incentives.filter((i) => i.status === "blocked"),
    },
  };
}

/** Where customs stands for the tab header: the latest declaration and whether it's cleared. */
export function customsStatus(declarations: readonly CustomsDeclaration[]): { latest: CustomsDeclaration | null; cleared: boolean; filed: boolean } {
  const live = declarations.filter((d) => d.status !== "cancelled").sort((a, b) => Date.parse(b.status_since) - Date.parse(a.status_since));
  return { latest: live[0] ?? null, cleared: live.some((d) => d.status === "cleared" || d.status === "completed"), filed: live.some((d) => d.status !== "draft") };
}

/** Documents grouped as the tab shows them: generated by us vs received from others; current versions only. */
export function documentsByOrigin(docs: readonly ShipmentDocument[]): { generated: ShipmentDocument[]; received: ShipmentDocument[] } {
  const current = docs.filter((d) => d.is_current && !d.archived_at);
  return { generated: current.filter((d) => d.source === "generated"), received: current.filter((d) => d.source !== "generated") };
}

/** Links out to the owning module's pages (routes from SCOPE §6). */
export const relatedHref = {
  declaration: (id: string) => `/customs?id=${encodeURIComponent(id)}`,
  customsJob: (shipmentId: string) => `/customs?shipment=${encodeURIComponent(shipmentId)}`,
  invoice: (id: string) => `/payments/invoices/${encodeURIComponent(id)}`,
  realisation: (id: string) => `/payments/realisation?id=${encodeURIComponent(id)}`,
  incentive: (id: string) => `/payments/incentives?id=${encodeURIComponent(id)}`,
  document: (id: string) => `/documents/${encodeURIComponent(id)}`,
  salesOrder: (id: string) => `/sales/orders/${encodeURIComponent(id)}`,
  letterOfCredit: (id: string) => `/letters-of-credit/${encodeURIComponent(id)}`,
  party: (id: string) => `/parties/${encodeURIComponent(id)}`,
  inboxThread: (id: string) => `/inbox?thread=${encodeURIComponent(id)}`,
  approvals: () => `/approvals`,
  import: () => `/import?kind=shipments`,
};
