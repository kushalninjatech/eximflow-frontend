/** Invoices, credit/debit notes and reminders (INV-01…03, REM-01): contract types and the domain interface. */
import type { QueryOf, Schema } from "@/lib/api/core/typed";

export type Invoice = Schema<"InvoiceRead">;
export type InvoiceDetail = Schema<"InvoiceDetail">;
export type InvoicePage = Schema<"Page_InvoiceRead_">;
export type InvoiceBoard = Schema<"InvoiceBoard">;
export type InvoiceGroup = Schema<"InvoiceGroup">;
export type InvoiceStatus = Schema<"InvoiceStatus">;
export type InvoiceKind = Schema<"InvoiceKind">;
export type InvoiceGroupBy = Schema<"InvoiceGroupBy">;
export type InvoiceCreate = Schema<"InvoiceCreate">;
export type InvoiceUpdate = Schema<"InvoiceUpdate">;
export type InvoiceFinalize = Schema<"InvoiceFinalize">;
export type InvoiceNote = Schema<"InvoiceNoteRead">;
export type InvoiceNotePage = Schema<"Page_InvoiceNoteRead_">;
export type InvoiceNoteCreate = Schema<"InvoiceNoteCreate">;
export type InvoiceNoteUpdate = Schema<"InvoiceNoteUpdate">;
export type InvoiceNoteKind = Schema<"InvoiceNoteKind">;
export type Allocation = Schema<"AllocationRead">;
export type PaymentPattern = Schema<"PatternRead">;
export type Reminder = Schema<"ReminderRead">;
export type ReminderTone = Schema<"ReminderTone">;
export type ReminderOutcome = Schema<"ReminderOutcome">;
export type ReminderListItem = Schema<"ReminderListItem">;
export type ReminderPage = Schema<"Page_ReminderListItem_">;
export type ReminderState = Schema<"ReminderState">;

type ListQuery = QueryOf<"/invoices">;
/** INV-01 table (cursor pages): every filter except grouping. */
export type InvoiceListQuery = Omit<ListQuery, "group_by" | "show_empty">;
/** INV-01 board: grouped by bucket or customer. */
export type InvoiceBoardQuery = Omit<ListQuery, "cursor"> & { group_by: InvoiceGroupBy };
export type ReminderQuery = QueryOf<"/reminders">;
export type NotesQuery = QueryOf<"/invoices/{invoice_id}/notes">;

export interface WriteOptions {
  idempotencyKey?: string;
}

export interface InvoicesApi {
  list(query?: InvoiceListQuery): Promise<InvoicePage>;
  board(query: InvoiceBoardQuery): Promise<InvoiceBoard>;
  get(id: string): Promise<InvoiceDetail>;
  create(body: InvoiceCreate, opts?: WriteOptions): Promise<InvoiceDetail>;
  /** Edit a draft (If-Match: the invoice's version). */
  update(id: string, body: InvoiceUpdate, version: number): Promise<InvoiceDetail>;
  /** Number and lock a draft. */
  finalize(id: string, body: InvoiceFinalize | null, version: number): Promise<InvoiceDetail>;
  /** Cancel with a reason (`POST …/transitions { to: "cancelled" }`). */
  cancel(id: string, reason: string, version: number): Promise<InvoiceDetail>;
  notes(id: string, query?: NotesQuery): Promise<InvoiceNotePage>;
  createNote(id: string, body: InvoiceNoteCreate, opts?: WriteOptions): Promise<InvoiceNote>;
  /** Change or cancel an issued note (If-Match: the note's version). */
  updateNote(id: string, noteId: string, body: InvoiceNoteUpdate, version: number): Promise<InvoiceNote>;
  /** Draft the next reminder into Approvals. Nothing is sent until a person approves it. */
  draftReminder(id: string, opts?: WriteOptions): Promise<ReminderOutcome>;
  reminders(query?: ReminderQuery): Promise<ReminderPage>;
}
