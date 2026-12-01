import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockResponse, pickAdapter, request } from "@/lib/api/core";
import * as m from "./mock";
import type {
  CollectionInput,
  IncentivesResponse,
  InvoiceRow,
  InvoiceQuery,
  InvoicesPage,
  PaymentReminder,
  PaymentsSummary,
  RealisationResponse,
  RealisationRow,
  RecordPaymentInput,
  ViewPreference,
} from "./types";

export type * from "./types";
export { DEFAULT_PREFERENCE } from "./mock";
export { COLLECTION, COLLECTION_LABEL, collectionMoveRefusal, promisedDateProblem } from "./collection";

export interface PaymentsApi {
  summary(): Promise<PaymentsSummary>;
  invoices(q: InvoiceQuery): Promise<InvoicesPage>;
  /** Drafted reminders; each is a pending approval. */
  reminders(): Promise<PaymentReminder[]>;
  /** Resolve the reminder's approval (optionally with edits). The outbox sends it. */
  approveReminder(r: PaymentReminder, edits?: { body: string }): Promise<PaymentReminder>;
  snoozeReminder(id: string, days: number): Promise<PaymentReminder>;
  realisation(): Promise<RealisationResponse>;
  /** A person approved the drafted certificate filing. Never called automatically. */
  fileCertificate(id: string): Promise<RealisationRow>;
  incentives(): Promise<IncentivesResponse>;
  /** Record where collecting an invoice stands. Never sends anything to the buyer. */
  setCollectionStatus(id: string, input: CollectionInput): Promise<InvoiceRow>;
  recordPayment(input: RecordPaymentInput): Promise<{ invoice_id: string; settled: boolean }>;
  exportInvoices(target: "tally"): Promise<{ count: number }>;
  viewPreference(): Promise<ViewPreference>;
  saveViewPreference(p: ViewPreference): Promise<ViewPreference>;
}

const http: PaymentsApi = {
  summary: () => request("/payments/summary"),
  invoices: (q) =>
    request("/invoices", {
      query: { bucket: q.bucket === "all" ? undefined : q.bucket, group_by: q.group_by, include_empty: q.include_empty, buyer: q.buyer, terms: q.terms },
    }),
  reminders: () => request("/payments/reminders"),
  approveReminder: (r, edits) => request(`/approvals/${r.approval_id}/approve`, { method: "POST", body: edits ? { edits } : {} }),
  snoozeReminder: (id, days) => request(`/payments/reminders/${id}/snooze`, { method: "POST", body: { days } }),
  realisation: () => request("/realisation"),
  fileCertificate: (id) => request(`/realisation/${id}/file`, { method: "POST", body: {} }),
  incentives: () => request("/incentives"),
  // TODO(verify): not in backend brief §5
  setCollectionStatus: (id, input) => request(`/invoices/${id}`, { method: "PATCH", body: { collection_status: input.status, promised_on: input.promised_on ?? null } }),
  recordPayment: (input) => request(`/invoices/${input.invoice_id}/payments`, { method: "POST", body: input }),
  exportInvoices: (target) => request("/payments/exports", { method: "POST", body: { target } }),
  viewPreference: () => request("/me/view-preferences/payments"),
  saveViewPreference: (p) => request("/me/view-preferences/payments", { method: "PUT", body: p }),
};

/** Run a mock mutation after the simulated latency, so errors surface as rejected promises. */
async function act<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}

const mock: PaymentsApi = {
  summary: () => mockResponse(m.getSummary()),
  invoices: (q) => mockResponse(m.getInvoices(q)),
  reminders: () => mockResponse(m.getReminders()),
  approveReminder: (r, edits) => act(() => m.approveReminder(r.id, edits)),
  snoozeReminder: (id, days) => act(() => m.snoozeReminder(id, days)),
  realisation: () => mockResponse(m.getRealisation()),
  fileCertificate: (id) => act(() => m.fileCertificate(id)),
  incentives: () => mockResponse(m.getIncentives()),
  setCollectionStatus: (id, input) => act(() => m.setCollectionStatus(id, input)),
  recordPayment: (input) => act(() => m.recordPayment(input)),
  exportInvoices: () => act(() => m.exportInvoices()),
  viewPreference: () => mockResponse(m.getPreference(), 0),
  saveViewPreference: (p) => act(() => m.savePreference(p)),
};

export const paymentsApi = pickAdapter({ mock, http });

export const paymentsKeys = {
  all: ["payments"] as const,
  summary: () => [...paymentsKeys.all, "summary"] as const,
  invoices: (q: InvoiceQuery) => [...paymentsKeys.all, "invoices", q] as const,
  reminders: () => [...paymentsKeys.all, "reminders"] as const,
  realisation: () => [...paymentsKeys.all, "realisation"] as const,
  incentives: () => [...paymentsKeys.all, "incentives"] as const,
  preference: () => [...paymentsKeys.all, "view-preference"] as const,
};

export function usePaymentsSummary() {
  return useQuery({ queryKey: paymentsKeys.summary(), queryFn: paymentsApi.summary });
}

export function useInvoices(q: InvoiceQuery) {
  return useQuery({ queryKey: paymentsKeys.invoices(q), queryFn: () => paymentsApi.invoices(q), placeholderData: keepPreviousData });
}

export function useReminders() {
  return useQuery({ queryKey: paymentsKeys.reminders(), queryFn: paymentsApi.reminders });
}

export function useRealisation() {
  return useQuery({ queryKey: paymentsKeys.realisation(), queryFn: paymentsApi.realisation });
}

export function useIncentives() {
  return useQuery({ queryKey: paymentsKeys.incentives(), queryFn: paymentsApi.incentives });
}

export function useViewPreference() {
  return useQuery({ queryKey: paymentsKeys.preference(), queryFn: paymentsApi.viewPreference, staleTime: Infinity });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: paymentsKeys.all });
}

export function useApproveReminder() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (v: { reminder: PaymentReminder; edits?: { body: string } }) => paymentsApi.approveReminder(v.reminder, v.edits), onSuccess: invalidate });
}

export function useSnoozeReminder() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (v: { id: string; days: number }) => paymentsApi.snoozeReminder(v.id, v.days), onSuccess: invalidate });
}

export function useFileCertificate() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => paymentsApi.fileCertificate(id), onSuccess: invalidate });
}

/** Patch one invoice inside a cached invoices page; when grouped by collection status, move it to its new group. */
export function patchInvoicesPage(page: InvoicesPage, q: InvoiceQuery, id: string, patch: Partial<InvoiceRow>): InvoicesPage {
  let moved: InvoiceRow | undefined;
  const groups = page.groups.map((g) => {
    const i = g.items.findIndex((r) => r.id === id);
    if (i === -1) return g;
    moved = { ...g.items[i], ...patch };
    if (q.group_by === "status" && patch.collection_status && patch.collection_status !== g.key) {
      return { ...g, items: g.items.filter((r) => r.id !== id), count: g.count - 1 };
    }
    return { ...g, items: g.items.map((r) => (r.id === id ? moved! : r)) };
  });
  if (!moved || q.group_by !== "status" || !patch.collection_status) return { ...page, groups };
  const to = patch.collection_status;
  const at = groups.findIndex((g) => g.key === to);
  if (at === -1) return { ...page, groups }; // the group is hidden (empty); the refetch brings it back
  const target = groups[at];
  if (target.items.some((r) => r.id === id)) return { ...page, groups };
  groups[at] = { ...target, items: [moved, ...target.items], count: target.count + 1 };
  return { ...page, groups };
}

/**
 * Move an invoice on the collection board. The cache changes at once; if the server refuses,
 * every invoices query goes back to what it was, and all of them are refetched when it settles.
 */
export function useSetCollectionStatus() {
  const qc = useQueryClient();
  const invoicesKey = [...paymentsKeys.all, "invoices"] as const;
  return useMutation({
    mutationFn: (v: { id: string; input: CollectionInput }) => paymentsApi.setCollectionStatus(v.id, v.input),
    onMutate: async ({ id, input }) => {
      await qc.cancelQueries({ queryKey: invoicesKey });
      const snapshot = qc.getQueriesData<InvoicesPage>({ queryKey: invoicesKey });
      const patch: Partial<InvoiceRow> = { collection_status: input.status, promised_on: input.status === "promised" ? input.promised_on : undefined };
      for (const [key, page] of snapshot) {
        if (page) qc.setQueryData<InvoicesPage>(key, patchInvoicesPage(page, key[2] as InvoiceQuery, id, patch));
      }
      return { snapshot };
    },
    onError: (_err, _v, ctx) => {
      for (const [key, page] of ctx?.snapshot ?? []) qc.setQueryData(key, page);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: invoicesKey }),
  });
}

export function useRecordPayment() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (input: RecordPaymentInput) => paymentsApi.recordPayment(input), onSuccess: invalidate });
}

export function useExportInvoices() {
  return useMutation({ mutationFn: () => paymentsApi.exportInvoices("tally") });
}

export function useSaveViewPreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: ViewPreference) => paymentsApi.saveViewPreference(p),
    onMutate: (p) => qc.setQueryData(paymentsKeys.preference(), p),
  });
}
