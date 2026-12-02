"use client";

/** TanStack Query hooks for invoices, notes and reminders. Keys from `opKey`; `["invoices"]` refreshes them all. */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useCursorList } from "@/lib/api/core/pagination";
import { patchQueries, useMoneyMutation } from "@/lib/api/payments/query";
import type {
  Invoice,
  InvoiceBoardQuery,
  InvoiceCreate,
  InvoiceDetail,
  InvoiceFinalize,
  InvoiceListQuery,
  InvoiceNote,
  InvoiceNoteCreate,
  InvoiceNotePage,
  InvoiceNoteUpdate,
  InvoicePage,
  InvoiceUpdate,
  ReminderListItem,
  ReminderPage,
  ReminderQuery,
} from "./api";
import { invoicesApi } from "./mock";

const p = (invoice_id: string) => ({ path: { invoice_id } });

export const invoiceKeys = {
  all: ["invoices"] as const,
  list: (q: InvoiceListQuery) => [...opKey("list_invoices", { query: q }), "infinite"] as const,
  board: (q: InvoiceBoardQuery) => opKey("list_invoices", { query: q }),
  detail: (id: string) => opKey("get_invoice", p(id)),
  notes: (id: string) => opKey("list_invoice_notes", p(id)),
  reminders: (q: ReminderQuery) => [...opKey("list_reminders", { query: q }), "infinite"] as const,
};

/** INV-01 table: cursor pages. */
export function useInvoiceList(query: InvoiceListQuery = {}, opts: { enabled?: boolean } = {}) {
  return useCursorList<Invoice, InvoicePage>({ queryKey: invoiceKeys.list(query), fetchPage: (cursor) => invoicesApi.list({ ...query, cursor }), enabled: opts.enabled });
}

/** INV-01 board: grouped by bucket or customer, totals per currency. */
export function useInvoiceBoard(query: InvoiceBoardQuery, opts: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: invoiceKeys.board(query), queryFn: () => invoicesApi.board(query), placeholderData: keepPreviousData, enabled: opts.enabled });
}

/** INV-02 record. */
export function useInvoice(id: string | null | undefined) {
  return useQuery({ queryKey: invoiceKeys.detail(id ?? ""), queryFn: () => invoicesApi.get(id as string), enabled: !!id });
}

export function useInvoiceNotes(id: string | null | undefined) {
  return useQuery({ queryKey: invoiceKeys.notes(id ?? ""), queryFn: () => invoicesApi.notes(id as string, { limit: 200 }), enabled: !!id });
}

/** REM-01. */
export function useReminderList(query: ReminderQuery = {}, opts: { enabled?: boolean } = {}) {
  return useCursorList<ReminderListItem, ReminderPage>({ queryKey: invoiceKeys.reminders(query), fetchPage: (cursor) => invoicesApi.reminders({ ...query, cursor }), enabled: opts.enabled });
}

/** Patch one invoice wherever it is cached: detail, list pages, board groups. */
function patchInvoice(qc: Parameters<typeof patchQueries>[0], id: string, patch: Partial<Invoice>) {
  const snap = patchQueries<unknown>(qc, invoiceKeys.all, (data) => {
    if (!data || typeof data !== "object") return data;
    const d = data as Record<string, unknown>;
    if (d.id === id) return { ...d, ...patch };
    if (Array.isArray(d.pages)) {
      return { ...d, pages: (d.pages as InvoicePage[]).map((pg) => ({ ...pg, items: pg.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })) };
    }
    if (Array.isArray(d.groups)) {
      return { ...d, groups: (d.groups as { items: Invoice[] }[]).map((g) => ({ ...g, items: g.items.map((i) => (i.id === id ? { ...i, ...patch } : i)) })) };
    }
    return data;
  });
  return snap;
}

export function useCreateInvoice() {
  return useMoneyMutation<InvoiceCreate, InvoiceDetail>({
    mutationFn: (body, idempotencyKey) => invoicesApi.create(body, { idempotencyKey }),
    affects: ["invoice"],
    idempotent: true,
    onSuccess: (qc, inv) => qc.setQueryData(invoiceKeys.detail(inv.id), inv),
  });
}

/** Edit a draft; the cached invoice shows the new values at once and rolls back if refused. */
export function useUpdateInvoice() {
  return useMoneyMutation<{ id: string; version: number; body: InvoiceUpdate }, InvoiceDetail>({
    mutationFn: ({ id, body, version }) => invoicesApi.update(id, body, version),
    affects: ["invoice"],
    optimistic: (qc, { id, body }) => {
      const patch: Partial<Invoice> = {};
      if (body.buyer_reference !== undefined) patch.buyer_reference = body.buyer_reference;
      if (body.issue_date) patch.issue_date = body.issue_date;
      if (body.due_date) patch.due_date = body.due_date;
      if (body.amount !== undefined && body.amount !== null) patch.total_amount = String(body.amount);
      return patchInvoice(qc, id, patch);
    },
    onSuccess: (qc, inv) => qc.setQueryData(invoiceKeys.detail(inv.id), inv),
  });
}

export function useFinalizeInvoice() {
  return useMoneyMutation<{ id: string; version: number; body?: InvoiceFinalize | null }, InvoiceDetail>({
    mutationFn: ({ id, body, version }) => invoicesApi.finalize(id, body ?? null, version),
    affects: ["invoice"],
    onSuccess: (qc, inv) => qc.setQueryData(invoiceKeys.detail(inv.id), inv),
  });
}

export function useCancelInvoice() {
  return useMoneyMutation<{ id: string; version: number; reason: string }, InvoiceDetail>({
    mutationFn: ({ id, reason, version }) => invoicesApi.cancel(id, reason, version),
    affects: ["invoice"],
    optimistic: (qc, { id, reason }) => patchInvoice(qc, id, { status: "cancelled", status_label: "Cancelled", cancel_reason: reason }),
    onSuccess: (qc, inv) => qc.setQueryData(invoiceKeys.detail(inv.id), inv),
  });
}

export function useCreateInvoiceNote(invoiceId: string) {
  return useMoneyMutation<InvoiceNoteCreate, InvoiceNote>({
    mutationFn: (body, idempotencyKey) => invoicesApi.createNote(invoiceId, body, { idempotencyKey }),
    affects: ["invoice_note"],
    idempotent: true,
  });
}

/** Change or cancel a note; the notes list shows it at once. */
export function useUpdateInvoiceNote(invoiceId: string) {
  return useMoneyMutation<{ noteId: string; version: number; body: InvoiceNoteUpdate }, InvoiceNote>({
    mutationFn: ({ noteId, body, version }) => invoicesApi.updateNote(invoiceId, noteId, body, version),
    affects: ["invoice_note"],
    optimistic: (qc, { noteId, body }) =>
      patchQueries<InvoiceNotePage>(qc, invoiceKeys.notes(invoiceId), (pg) => ({
        ...pg,
        items: pg.items.map((n) =>
          n.id === noteId
            ? {
                ...n,
                ...(body.status === "cancelled" ? { status: "cancelled" as const, status_label: "Cancelled", cancel_reason: body.cancel_reason ?? null } : {}),
                ...(body.amount !== undefined && body.amount !== null ? { amount: String(body.amount) } : {}),
                ...(body.reason ? { reason: body.reason } : {}),
              }
            : n,
        ),
      })),
  });
}

/** Draft the next reminder into Approvals; the row says "Waiting for approval" at once. */
export function useDraftReminder() {
  return useMoneyMutation<{ invoiceId: string }, Awaited<ReturnType<typeof invoicesApi.draftReminder>>>({
    mutationFn: ({ invoiceId }, idempotencyKey) => invoicesApi.draftReminder(invoiceId, { idempotencyKey }),
    affects: ["reminder"],
    idempotent: true,
    optimistic: (qc, { invoiceId }) =>
      patchQueries<{ pages: ReminderPage[] }>(qc, ["reminders"], (d) =>
        d && Array.isArray(d.pages) ? { ...d, pages: d.pages.map((pg) => ({ ...pg, items: pg.items.map((r) => (r.invoice.id === invoiceId ? { ...r, can_draft: false } : r)) })) } : d,
      ),
  });
}
