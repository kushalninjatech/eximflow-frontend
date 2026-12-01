/**
 * Claims domain types (CLM-01 register, CLM-02 record): quality, quantity, transit-damage and credit-insurance
 * claims — received from buyers (against us) or filed by us (with an insurer, a carrier or a supplier) — with
 * evidence, survey, root cause, settlement (credit note, refund, payment), recoveries and deadlines.
 *
 * API_PLAN §15: `/claims` CRUD + `/transitions` + `/settlement`. Not in openapi.json yet, so written by hand;
 * sub-resources the record page needs beyond that row (evidence, settlement approval, recoveries) are marked as
 * inferred in http.ts. Generated types are reused where they exist (MoneyRead).
 */
import type { Schema } from "@/lib/api/core/typed";

export type Money = Schema<"MoneyRead">;
export type { ListOpts, Page, WriteOpts } from "@/lib/api/risk/types";

export type ClaimKind = "quality" | "quantity" | "transit_damage" | "credit_insurance" | "other";
/** `received`: a buyer claims against us. `filed`: we claim from an insurer, a carrier or a supplier. */
export type ClaimDirection = "received" | "filed";
export type CounterpartyRole = "buyer" | "insurer" | "carrier" | "supplier" | "other";

export type ClaimStatus = "draft" | "lodged" | "surveying" | "negotiating" | "agreed" | "settled" | "rejected" | "withdrawn";

export type RootCause = "packing" | "production" | "raw_material" | "handling_in_transit" | "carrier" | "documentation" | "buyer_side" | "weather" | "insolvency" | "protracted_default" | "unknown";

export type EvidenceKind = "photo" | "survey_report" | "lab_report" | "invoice" | "packing_list" | "bill_of_lading" | "delivery_receipt" | "correspondence" | "credit_note" | "other";

export type SettlementMethod =
  /* received */
  | "credit_note"
  | "refund"
  | "replacement"
  | "discount_next_order"
  /* filed */
  | "insurer_payment"
  | "carrier_payment"
  | "supplier_credit"
  /* either */
  | "write_off";

export type RecoverySource = "insurer" | "carrier" | "supplier" | "other";

export interface ClaimCounterparty {
  party_id: string | null;
  name: string;
  country: string | null;
  role: CounterpartyRole;
}

export interface ClaimEvidence {
  id: string;
  kind: EvidenceKind;
  file_name: string;
  size_bytes: number;
  content_type: string;
  note: string | null;
  uploaded_at: string;
  uploaded_by_name: string;
}

export interface ClaimSurvey {
  surveyor: string;
  appointed_on: string | null;
  inspected_on: string | null;
  location: string | null;
  /** The survey report, one of the claim's evidence ids. */
  report_evidence_id: string | null;
  assessed_loss: Money | null;
  findings: string | null;
}

export interface ClaimSettlement {
  method: SettlementMethod;
  amount: Money;
  settled_on: string;
  reference: string | null;
  /** The credit note EximFlow issued (received claims settled by credit note). */
  credit_note_id: string | null;
  credit_note_ref: string | null;
  note: string | null;
  proposed_by_name: string;
  proposed_at: string;
  /** Payouts (refund, write-off) need a second finance person: pending until approved. */
  approval: { status: "not_needed" | "pending" | "approved" | "rejected"; by_name: string | null; at: string | null; reason: string | null };
}

export interface ClaimRecovery {
  id: string;
  source: RecoverySource;
  from_name: string;
  amount: Money;
  received_on: string;
  reference: string | null;
}

export interface ClaimEvent {
  at: string;
  by_name: string | null;
  kind: "created" | "status" | "survey" | "evidence" | "settlement" | "recovery" | "edit";
  from: ClaimStatus | null;
  to: ClaimStatus | null;
  text: string | null;
}

/** MOCK: GET /claims list row. */
export interface Claim {
  id: string;
  ref: string;
  kind: ClaimKind;
  direction: ClaimDirection;
  status: ClaimStatus;
  title: string;
  counterparty: ClaimCounterparty;
  /** The buyer of the trade (also on filed claims, for context). */
  buyer_name: string | null;
  shipment_id: string | null;
  shipment_ref: string | null;
  sales_order_ref: string | null;
  invoice_ref: string | null;
  policy_id: string | null;
  policy_no: string | null;
  claimed: Money;
  assessed: Money | null;
  agreed: Money | null;
  settled: Money | null;
  recovered: Money;
  /** Received: what it cost us after recoveries. Filed: what we lost that nobody paid. */
  net: Money;
  /** Base-currency equivalent of `claimed` at `fx_rate` (null when the claim is in base currency). */
  claimed_base: Money | null;
  fx_rate: string | null;
  incident_date: string | null;
  discovered_on: string | null;
  notified_on: string | null;
  /** The nearest hard deadline (time bar) — see logic.claimDeadlines for all. */
  time_bar: string | null;
  owner_id: string | null;
  owner_name: string | null;
  evidence_count: number;
  /** A refund or write-off waits for a second person's approval. */
  settlement_pending: boolean;
  version: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

/** MOCK: GET /claims/{claim_id}. */
export interface ClaimDetail extends Claim {
  description: string | null;
  quantity_affected: { value: string; unit: string } | null;
  root_cause: RootCause | null;
  corrective_action: string | null;
  survey: ClaimSurvey | null;
  settlement: ClaimSettlement | null;
  recoveries: ClaimRecovery[];
  evidence: ClaimEvidence[];
  rejection_reason: string | null;
  withdrawal_reason: string | null;
  /** Credit insurance: the invoice's original due date and when the threatened loss was notified. */
  due_date: string | null;
  events: ClaimEvent[];
}

export type ClaimGroupBy = "status" | "kind" | "direction";

export interface ClaimFilters {
  q?: string;
  kind?: ClaimKind;
  direction?: ClaimDirection;
  status?: ClaimStatus | ClaimStatus[];
  party_id?: string;
  shipment_id?: string;
  policy_id?: string;
  /** Only claims not yet settled, rejected or withdrawn. */
  open?: boolean;
  include_archived?: boolean;
}

export interface ClaimGroup {
  key: string;
  label: string;
  count: number;
  /** Claimed totals per currency (never one wrong mixed total). */
  totals: Money[];
  items: Claim[];
}

export interface ClaimBoard {
  groups: ClaimGroup[];
  total: number;
}

/** MOCK: body of POST /claims. */
export interface ClaimCreate {
  kind: ClaimKind;
  direction: ClaimDirection;
  title: string;
  counterparty: ClaimCounterparty;
  buyer_name?: string | null;
  shipment_id?: string | null;
  shipment_ref?: string | null;
  sales_order_ref?: string | null;
  invoice_ref?: string | null;
  policy_id?: string | null;
  claimed: Money;
  fx_rate?: string | null;
  incident_date?: string | null;
  discovered_on?: string | null;
  notified_on?: string | null;
  due_date?: string | null;
  description?: string | null;
  quantity_affected?: { value: string; unit: string } | null;
  owner_id?: string | null;
}

/** MOCK: body of PATCH /claims/{claim_id}. Status, settlement and recoveries have their own endpoints. */
export type ClaimUpdate = Partial<Omit<ClaimCreate, "kind" | "direction">> & {
  assessed?: Money | null;
  agreed?: Money | null;
  survey?: ClaimSurvey | null;
  root_cause?: RootCause | null;
  corrective_action?: string | null;
};

/** MOCK: body of POST /claims/{claim_id}/transitions. */
export interface ClaimTransition {
  to: Exclude<ClaimStatus, "draft" | "settled">;
  reason?: string | null;
}

/** MOCK: body of PUT /claims/{claim_id}/settlement. */
export interface SettlementInput {
  method: SettlementMethod;
  amount: Money;
  settled_on: string;
  reference?: string | null;
  note?: string | null;
}

/** MOCK: body of POST /claims/{claim_id}/settlement/decide (second finance person). */
export interface SettlementDecision {
  decision: "approve" | "reject";
  reason?: string | null;
}

/** MOCK: body of POST /claims/{claim_id}/recoveries. */
export interface RecoveryInput {
  source: RecoverySource;
  from_name: string;
  amount: Money;
  received_on: string;
  reference?: string | null;
}

/** MOCK: multipart fields of POST /claims/{claim_id}/evidence. */
export interface EvidenceInput {
  kind: EvidenceKind;
  file: File | { name: string; size: number; type: string };
  note?: string | null;
}
