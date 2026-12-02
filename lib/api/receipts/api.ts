/** Receipts (RCP-01…03): payments received, allocation to invoices, statements. Contract types and interface. */
import type { QueryOf, Schema } from "@/lib/api/core/typed";

export type Payment = Schema<"PaymentRead">;
export type PaymentDetail = Schema<"PaymentDetail">;
export type PaymentPage = Schema<"Page_PaymentRead_">;
export type PaymentStatus = Schema<"PaymentStatus">;
export type PaymentSource = Schema<"PaymentSource">;
export type PaymentCreate = Schema<"PaymentCreate-Input">;
export type Allocation = Schema<"AllocationRead">;
export type AllocateRequest = Schema<"AllocateRequest">;
export type AllocateLine = Schema<"AllocateLine">;
export type AllocateResult = Schema<"AllocateResult">;
export type SuggestionList = Schema<"SuggestionList">;
export type Suggestion = Schema<"SuggestionRead">;
export type SuggestionLine = Schema<"SuggestionLineRead">;
export type MatchKind = Schema<"MatchKind">;
export type StatementImportResult = Schema<"StatementImportResult">;
export type StatementIssue = Schema<"StatementIssueRead">;
export type PaymentAdviceSuggestion = Schema<"PaymentAdviceSuggestion">;

export type ReceiptQuery = QueryOf<"/payments">;

export interface WriteOptions {
  idempotencyKey?: string;
}

export interface ReceiptsApi {
  list(query?: ReceiptQuery): Promise<PaymentPage>;
  get(id: string): Promise<PaymentDetail>;
  /** Record money received as the bank reported it (RCP-02). */
  record(body: PaymentCreate, opts?: WriteOptions): Promise<PaymentDetail>;
  /** Ranked matches to open invoices (RCP-03). Nothing is applied. */
  suggestions(id: string): Promise<SuggestionList>;
  /** Apply allocation lines; `version` is the payment's (If-Match, optional on the API). */
  allocate(id: string, body: AllocateRequest, version?: number, opts?: WriteOptions): Promise<AllocateResult>;
  /** Undo one allocation (If-Match: the payment's version). */
  undoAllocation(id: string, allocationId: string, version: number, reason?: string | null): Promise<PaymentDetail>;
  /** Upload a bank statement (CSV or MT940); one receipt per incoming line. */
  importStatement(file: File | Blob, currency?: string | null, opts?: WriteOptions): Promise<StatementImportResult>;
  /** AI twin of RCP-02: read a bank advice email into a suggested payment (feature `smart_inbox`). */
  suggestFromMessage(messageId: string): Promise<PaymentAdviceSuggestion>;
}
