import type { Evidence, Grouped, Money, Tone } from "@/lib/api/core/types";

/** Receivables ageing buckets, by days past the due date. */
export type AgeingBucket = "not_due" | "overdue_1_30" | "overdue_31_60" | "overdue_60_plus";

export type InvoiceGroupBy = "ageing" | "buyer" | "terms";

/**
 * Jurisdiction-specific names for realisation and incentives come from the tenant's
 * country pack (backend ADR 0003), never from components. India: FIRA → e-BRC → DGFT.
 */
export interface RealisationStageDef {
  key: RealisationStage;
  /** Short label under the progress bar, e.g. "FIRA". */
  label: string;
  /** Longer phrase for the tracker header, e.g. "FIRA from bank". */
  description: string;
}

export type RealisationStage = "paid" | "bank_advice" | "certificate_filed" | "certificate_issued";

export interface CountryPackCopy {
  code: string;
  name: string;
  /** Bank's payment advice, e.g. "FIRA". */
  bank_advice: string;
  /** Realisation certificate, e.g. "e-BRC". */
  certificate: string;
  /** Authority that issues it, e.g. "DGFT". */
  authority: string;
  stages: RealisationStageDef[];
  /** How claims are handled for this pack, shown under incentive claims. */
  incentives_note: string;
}

export interface PaymentsSummary {
  /** Sums across currencies are only ever made in this currency, from each invoice's converted figure. */
  reporting_currency: string;
  outstanding: { amount: Money; invoices: number; buyers: number };
  overdue: { amount: Money; invoices: number; oldest_days: number };
  awaiting_certificate: { count: number };
  incentives_due: { amount: Money; programs: string[]; shipping_bills: number };
  ageing: { key: AgeingBucket; label: string; amount: Money; count: number }[];
  pack: CountryPackCopy;
}

export type PaymentTerms = "CAD" | "DA 30" | "DA 45" | "DA 60" | "LC 60" | "Advance";

export interface InvoiceRow {
  id: string;
  number: string;
  buyer: { id: string; name: string; initials: string };
  shipment_ref: string;
  terms: PaymentTerms;
  /** In the invoice currency. */
  amount: Money;
  /** The same amount in the reporting currency, from the data (rate + date), never converted in the UI. */
  reporting_amount: Money;
  fx?: { rate: string; as_of: string };
  issued_at: string;
  due_at: string;
  bucket: AgeingBucket;
  /** Positive when overdue. */
  days_overdue: number;
  /** "they usually pay 4 days late" — learned pattern, if any. */
  buyer_pattern?: string;
}

export type InvoicesPage = Grouped<InvoiceRow>;

export interface InvoiceQuery {
  bucket: AgeingBucket | "all";
  group_by: InvoiceGroupBy;
  include_empty: boolean;
  buyer?: string;
  terms?: PaymentTerms;
}

export type ReminderChannel = "email" | "whatsapp";
export type ReminderStatus = "ready" | "approved" | "snoozed";

/** A drafted payment reminder. It is a pending approval: nothing is sent until a person approves it. */
export interface PaymentReminder {
  id: string;
  approval_id: string;
  invoice_id: string;
  to: string;
  channel: ReminderChannel;
  why: string;
  body: string;
  status: ReminderStatus;
  snoozed_until?: string;
  edited?: boolean;
}

export interface RealisationRow {
  id: string;
  invoice_id: string;
  invoice_number: string;
  buyer: string;
  received: Money;
  /** How many of `pack.stages` are complete (0–4); the next one is in progress. */
  completed: number;
  next: { text: string; tone: Tone };
  /** True when the bank advice is matched and the certificate can be drafted for filing. */
  can_file: boolean;
  shortfall?: Money;
  filing_draft?: { field: string; value: string }[];
}

export interface RealisationResponse {
  pack: CountryPackCopy;
  items: RealisationRow[];
}

export interface IncentiveProgram {
  key: string;
  name: string;
  due: Money;
  how: string;
  /** Shipping bills per state. */
  done: { count: number; label: string };
  pending: { count: number; label: string };
  issues: { count: number; label: string };
  note: string;
  evidence?: Evidence;
  /** The drafted claim or amendment waiting in Approvals, if any. */
  approval_id?: string;
}

export interface IncentivesResponse {
  pack: CountryPackCopy;
  programs: IncentiveProgram[];
}

export interface RecordPaymentInput {
  invoice_id: string;
  amount: Money;
  received_on: string;
  reference: string;
}

export interface ViewPreference {
  layout: "list" | "board";
  group_by: InvoiceGroupBy;
  show_empty: boolean;
}
