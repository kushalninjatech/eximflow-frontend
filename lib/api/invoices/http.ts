/** Invoices over the typed operations (real paths and schema types from openapi.json). */
import { callOp } from "@/lib/api/core/ops";
import { etagFor } from "@/lib/api/core/etag";
import type { InvoiceBoard, InvoicePage, InvoicesApi } from "./api";

const path = (invoice_id: string) => ({ invoice_id });

export const invoicesHttp: InvoicesApi = {
  list: async (query) => (await callOp("list_invoices", { query })) as InvoicePage,
  board: async (query) => (await callOp("list_invoices", { query })) as InvoiceBoard,
  get: (id) => callOp("get_invoice", { path: path(id) }),
  create: (body, opts) => callOp("create_invoice", { body, idempotencyKey: opts?.idempotencyKey }),
  update: (id, body, version) => callOp("update_invoice", { path: path(id), body, ifMatch: etagFor(version) }),
  finalize: (id, body, version) => callOp("finalize_invoice", { path: path(id), body, ifMatch: etagFor(version) }),
  cancel: (id, reason, version) => callOp("transition_invoice", { path: path(id), body: { to: "cancelled", reason }, ifMatch: etagFor(version) }),
  notes: (id, query) => callOp("list_invoice_notes", { path: path(id), query }),
  createNote: (id, body, opts) => callOp("create_invoice_note", { path: path(id), body, idempotencyKey: opts?.idempotencyKey }),
  updateNote: (id, noteId, body, version) => callOp("update_invoice_note", { path: { invoice_id: id, note_id: noteId }, body, ifMatch: etagFor(version) }),
  draftReminder: (id, opts) => callOp("draft_reminder", { path: path(id), idempotencyKey: opts?.idempotencyKey }),
  reminders: (query) => callOp("list_reminders", { query }),
};
