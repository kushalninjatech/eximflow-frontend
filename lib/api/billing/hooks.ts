"use client";

import type { BillingInvoice } from "./api";

import { useQuery } from "@tanstack/react-query";
import { useCursorList } from "@/lib/api/core/pagination";
import { billingApi } from "./index";

export const billingKeys = { overview: ["billing"] as const, invoices: ["billing", "invoices"] as const };

/** Owner only (billing lives with workspace data rights). */
export function useBilling(options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: billingKeys.overview, queryFn: () => billingApi().overview(), enabled: options.enabled });
}

export function useBillingInvoices(options: { enabled?: boolean } = {}) {
  return useCursorList<BillingInvoice, { items: BillingInvoice[]; next_cursor: string | null }>({ queryKey: billingKeys.invoices, fetchPage: (cursor) => billingApi().invoices({ cursor }), enabled: options.enabled });
}
