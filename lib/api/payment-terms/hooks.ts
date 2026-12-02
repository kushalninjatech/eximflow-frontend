"use client";

import { useQuery } from "@tanstack/react-query";
import { etagOf } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { ALL } from "@/lib/api/setup/adapter";
import { removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { PaymentTermQuery } from "./api";
import { paymentTermsApi } from "./index";
import type { PaymentTerm, PaymentTermCreate, PaymentTermUpdate } from "./logic";

export const paymentTermKeys = {
  all: ["payment-terms"] as const,
  list: (query: PaymentTermQuery = {}) => opKey("list_payment_terms", { query: { limit: ALL, ...query } }),
  detail: (id: string) => opKey("get_payment_term", { path: { payment_term_id: id } }),
};

/** All live terms (pickers on quotations and sales orders use this too). */
export function usePaymentTerms(query: PaymentTermQuery = {}) {
  return useQuery({ queryKey: paymentTermKeys.list(query), queryFn: () => paymentTermsApi().list({ limit: ALL, ...query }), select: (p) => p.items, staleTime: 60_000 });
}

export function usePaymentTerm(id: string | null | undefined) {
  return useQuery({ queryKey: paymentTermKeys.detail(id ?? ""), queryFn: () => paymentTermsApi().get(id!), enabled: !!id });
}

export function useCreatePaymentTerm() {
  return useSetupMutation({ mutationFn: (body: PaymentTermCreate, { idempotencyKey }) => paymentTermsApi().create(body, { idempotencyKey }), invalidate: () => [paymentTermKeys.all] });
}

export function useUpdatePaymentTerm() {
  return useSetupMutation({ mutationFn: ({ term, patch }: { term: PaymentTerm; patch: PaymentTermUpdate }) => paymentTermsApi().update(term.id, patch, etagOf(term)), invalidate: () => [paymentTermKeys.all] });
}

export function useArchivePaymentTerm() {
  return useSetupMutation({
    mutationFn: (term: PaymentTerm) => paymentTermsApi().archive(term.id, etagOf(term)),
    optimistic: [{ key: paymentTermKeys.all, update: (old, t) => removeFrom<PaymentTerm>(old, t.id) }],
    invalidate: () => [paymentTermKeys.all],
  });
}
