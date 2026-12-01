/** Bank submissions (BNK-01…BNK-05, LC-03f): contract types from openapi.json, plus bank facilities (not yet in the contract). */
import type { OpInit } from "@/lib/api/core/ops";
import type { Schema } from "@/lib/api/core/typed";

export type BankSubmission = Schema<"BankSubmissionRead">;
export type BankSubmissionCreate = Schema<"BankSubmissionCreate">;
/** `BankSubmissionCreate` with its server defaults optional (`tenor_days` 0). */
export type BankSubmissionCreateInput = Omit<BankSubmissionCreate, "tenor_days"> & { tenor_days?: number };
export type BankSubmissionUpdate = Schema<"BankSubmissionUpdate">;
export type BankSubmissionStatus = Schema<"BankSubmissionStatus">;
export type BankRoute = Schema<"BankRoute">;
export type SubmissionTransitionIn = Schema<"SubmissionTransitionIn">;
export type SubmissionTarget = SubmissionTransitionIn["to"];
export type AcceptanceIn = Schema<"AcceptanceIn">;
export type BankDiscrepancy = Schema<"app__schemas__bank_submission__DiscrepancyRead">;
export type DiscrepancyCreate = Schema<"DiscrepancyCreate">;
export type DiscrepancyUpdate = Schema<"DiscrepancyUpdate">;
export type DiscrepancyResolution = Schema<"DiscrepancyResolution">;
export type SubmissionDocumentIn = Schema<"SubmissionDocumentIn">;
export type SubmissionDocument = Schema<"SubmissionDocumentRead">;
export type SubmissionWarning = Schema<"SubmissionWarning">;
export type BankSubmissionPage = Schema<"Page_BankSubmissionRead_">;

export type BankSubmissionQuery = NonNullable<OpInit<"list_bank_submissions">["query"]>;

export const BANK_STATUSES: readonly BankSubmissionStatus[] = ["draft", "submitted", "forwarded", "accepted", "settled", "refused", "cancelled"];
export const BANK_ROUTES: readonly BankRoute[] = ["lc", "dp", "da", "direct"];
export const TERMINAL_SUBMISSION_STATUSES: readonly BankSubmissionStatus[] = ["settled", "refused", "cancelled"];
/** Drawings under an LC: what counts against its balance. */
export const DRAWN_STATUSES: readonly BankSubmissionStatus[] = ["submitted", "forwarded", "accepted", "settled"];
/** Not finished yet: blocks closing the LC. */
export const OPEN_DRAWING_STATUSES: readonly BankSubmissionStatus[] = ["submitted", "forwarded", "accepted"];
/** Any drawing that isn't cancelled or refused: blocks cancelling the LC. */
export const LIVE_SUBMISSION_STATUSES: readonly BankSubmissionStatus[] = ["draft", "submitted", "forwarded", "accepted", "settled"];
export const OPEN_DISCREPANCY_STATUSES: readonly DiscrepancyResolution[] = ["open", "waiver_sought"];

/* ------------------------------------------------------------------ */
/* Bank facilities (BNK-05, P2). Not in openapi.json yet: API_PLAN §9  */
/* lists `/bank-facilities` CRUD + `/drawdowns` as new. Hand-written   */
/* until the backend publishes the schema.                             */
/* ------------------------------------------------------------------ */

export type FacilityKind = "packing_credit" | "pcfc" | "bill_discounting" | "bill_negotiation" | "overdraft";
export type DrawdownStatus = "outstanding" | "repaid" | "overdue";

export interface BankFacility {
  id: string;
  bank_id: string;
  bank_name: string | null;
  kind: FacilityKind;
  /** The bank's name for it ("PCFC – USD", "EPC"). */
  name: string;
  currency: string;
  limit_amount: string;
  /** Days a drawdown may run before it must be repaid (180 for pre-shipment credit is common). */
  tenor_days: number | null;
  /** Annual rate as a decimal string ("7.25"), when known. */
  interest_rate_pct: string | null;
  sanctioned_on: string | null;
  review_on: string | null;
  notes: string | null;
  drawn_amount: string;
  available_amount: string;
  utilised_pct: string;
  drawdowns: FacilityDrawdown[];
  archived_at: string | null;
  version: number;
  created_at: string;
  updated_at: string;
}

export interface FacilityDrawdown {
  id: string;
  facility_id: string;
  amount: string;
  currency: string;
  drawn_on: string;
  due_on: string | null;
  repaid_on: string | null;
  /** The order, shipment or bill the money financed. */
  reference: string | null;
  shipment_id: string | null;
  bank_submission_id: string | null;
  status: DrawdownStatus;
  days_to_due: number | null;
}

export interface BankFacilityCreate {
  bank_id: string;
  kind: FacilityKind;
  name: string;
  currency: string;
  limit_amount: string;
  tenor_days?: number | null;
  interest_rate_pct?: string | null;
  sanctioned_on?: string | null;
  review_on?: string | null;
  notes?: string | null;
}

export type BankFacilityUpdate = Partial<Omit<BankFacilityCreate, "kind">>;

export interface DrawdownCreate {
  amount: string;
  drawn_on: string;
  due_on?: string | null;
  reference?: string | null;
  shipment_id?: string | null;
  bank_submission_id?: string | null;
}

export interface DrawdownRepay {
  repaid_on: string;
}

export const FACILITY_KINDS: readonly FacilityKind[] = ["packing_credit", "pcfc", "bill_discounting", "bill_negotiation", "overdraft"];
