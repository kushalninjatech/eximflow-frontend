/**
 * Invoices mock adapter: the interface over the shared money mock database, plus the typed-operation handlers
 * (`defineMockOp`) so any screen calling `useOp("list_invoices")` gets the same data in mock mode. A drafted
 * reminder is resolved when Approvals approves or rejects it (mock stream `approval.approved|rejected`).
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { subscribeMockStream } from "@/lib/api/stream/mock";
import { mocked, switchable } from "@/lib/api/payments/adapter";
import * as m from "@/lib/api/payments/mock";
import type { InvoicesApi } from "./api";
import { invoicesHttp } from "./http";

export const invoicesMock: InvoicesApi = {
  list: (q) => mocked(() => m.listInvoices(q)),
  board: (q) => mocked(() => m.boardInvoices(q)),
  get: (id) => mocked(() => m.getInvoice(id)),
  create: (body) => mocked(() => m.createInvoice(body)),
  update: (id, body, version) => mocked(() => m.updateInvoice(id, body, version)),
  finalize: (id, body, version) => mocked(() => m.finalizeInvoice(id, body, version)),
  cancel: (id, reason, version) => mocked(() => m.transitionInvoice(id, { to: "cancelled", reason }, version)),
  notes: (id, q) => mocked(() => m.listNotes(id, q)),
  createNote: (id, body) => mocked(() => m.createNote(id, body)),
  updateNote: (id, noteId, body, version) => mocked(() => m.updateNote(id, noteId, body, version)),
  draftReminder: (id) => mocked(() => m.draftReminder(id)),
  reminders: (q) => mocked(() => m.listReminders(q)),
};

export const invoicesApi: InvoicesApi = switchable({ mock: invoicesMock, http: invoicesHttp });

let registered = false;

/** Typed-operation handlers for mock mode (idempotent). */
export function registerInvoiceMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("list_invoices", ({ query }) => mocked(() => (query?.group_by ? m.boardInvoices({ ...query, group_by: query.group_by }) : m.listInvoices(query ?? {}))));
  defineMockOp("get_invoice", ({ path }) => mocked(() => m.getInvoice(path!.invoice_id)));
  defineMockOp("create_invoice", ({ body }) => mocked(() => m.createInvoice(body!)));
  defineMockOp("update_invoice", ({ path, body, ifMatch }) => mocked(() => m.updateInvoice(path!.invoice_id, body!, ifMatch)));
  defineMockOp("finalize_invoice", ({ path, body, ifMatch }) => mocked(() => m.finalizeInvoice(path!.invoice_id, body ?? null, ifMatch)));
  defineMockOp("transition_invoice", ({ path, body, ifMatch }) => mocked(() => m.transitionInvoice(path!.invoice_id, body!, ifMatch)));
  defineMockOp("list_invoice_notes", ({ path, query }) => mocked(() => m.listNotes(path!.invoice_id, query)));
  defineMockOp("create_invoice_note", ({ path, body }) => mocked(() => m.createNote(path!.invoice_id, body!)));
  defineMockOp("update_invoice_note", ({ path, body, ifMatch }) => mocked(() => m.updateNote(path!.invoice_id, path!.note_id, body!, ifMatch)));
  defineMockOp("draft_reminder", ({ path }) => mocked(() => m.draftReminder(path!.invoice_id)));
  defineMockOp("list_reminders", ({ query }) => mocked(() => m.listReminders(query)));
  // Approvals decides drafted reminders; the outbox "sends" on approve.
  subscribeMockStream((e) => {
    if (e.type !== "approval.approved" && e.type !== "approval.rejected") return;
    const id = (e.payload.approval_id as string | undefined) ?? e.subject_id ?? null;
    if (id) m.resolveReminderApproval(id, e.type === "approval.approved" ? "approved" : "rejected");
  });
}
