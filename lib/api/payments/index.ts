import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockResponse, pickAdapter, request } from "@/lib/api/core";
import * as m from "./mock";
import type {
  IncentivesResponse,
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
