/**
 * Risk domain types (Group R): sanctions / denied-party screening (SCR-01) and insurance policies with
 * per-shipment declarations (INS-01).
 *
 * None of these endpoints is in openapi.json yet, so the types are written by hand from the backend's design:
 * - screening: branch `feat/screening`, `app/core/screening_constants.py`, plan G1-screening (ADRs 0234, 0235);
 * - insurance: API_PLAN §15 (`/insurance-policies` CRUD, `/insurance-declarations` CRUD).
 * Generated types are reused wherever one exists (MoneyRead, TransportMode, PartyRole). Replace the hand-written
 * ones with `Schema<"…">` after `pnpm api:types` once the backend publishes them.
 */
import type { Schema } from "@/lib/api/core/typed";

export type Money = Schema<"MoneyRead">;
export type TransportMode = Schema<"app__core__shipment_constants__TransportMode">;

export interface Page<T> {
  items: T[];
  next_cursor: string | null;
}

export interface ListOpts {
  cursor?: string | null;
  limit?: number;
  signal?: AbortSignal;
}

export interface WriteOpts {
  ifMatch?: string;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

/* ================================================================== */
/* screening (ADR 0234 lists and matching, ADR 0235 screenings/holds)  */
/* ================================================================== */

/** The official lists screened against (GLOBAL_PLAN §5.5). `fake` exists only outside production. */
export type ScreeningListCode = "us_csl" | "uk_sl" | "un_sc" | "eu_fsf" | "ca_sema" | "au_dfat" | "ch_seco" | "fake";
export type ListEntityType = "individual" | "entity" | "vessel" | "aircraft" | "unknown";
export type ListNameKind = "primary" | "alias" | "former" | "original_script";
export type AliasStrength = "strong" | "weak";
export type ScreeningTrigger = "party_created" | "party_changed" | "party_restored" | "list_update" | "manual" | "order_confirmation" | "document_finalization";
export type ScreeningStatus = "clear" | "potential_match";
export type MatchType = "exact" | "strong" | "possible";
export type MatchStatus = "pending" | "cleared" | "confirmed";
export type MatchDecision = "cleared" | "confirmed";

/** MOCK: GET /screening-lists — a list and its current version. */
export interface ScreeningList {
  code: ScreeningListCode;
  name: string;
  publisher: string;
  source_url: string;
  licence: string;
  licence_verified: boolean;
  current_version: {
    id: string;
    /** Publisher's version or the content hash's short form. */
    label: string;
    published_at: string | null;
    fetched_at: string;
    entry_count: number;
  } | null;
}

/** The record a screening ran for, beyond the party itself (order confirmation, document finalisation). */
export interface ScreeningContext {
  subject_type: "sales_order" | "shipment" | "document";
  subject_id: string;
  ref: string;
}

/** MOCK: GET /screenings — one run for one party. */
export interface Screening {
  id: string;
  party_id: string;
  party_name: string;
  party_country: string;
  /** Names that were screened: legal name, display name, former names. */
  names_screened: string[];
  lists: { code: ScreeningListCode; version_label: string }[];
  trigger: ScreeningTrigger;
  context: ScreeningContext | null;
  status: ScreeningStatus;
  match_count: number;
  /** Matches nobody has decided yet: while > 0 the party's orders and documents are held (409 screening_unresolved). */
  pending_count: number;
  screened_at: string;
  /** Null when the system screened (create/change hook, list update). */
  screened_by: string | null;
  screened_by_name: string | null;
}

export interface ListEntry {
  entry_id: string;
  list_code: ScreeningListCode;
  list_version_label: string;
  primary_name: string;
  /** The listed name that matched (may be an alias or the original script). */
  matched_name: string;
  name_kind: ListNameKind;
  alias_strength: AliasStrength;
  entity_type: ListEntityType;
  programmes: string[];
  countries: string[];
  listed_on: string | null;
  remarks: string | null;
  source_url: string | null;
}

/** MOCK: one potential hit inside a screening. Versioned: deciding sends If-Match. */
export interface ScreeningMatch {
  id: string;
  screening_id: string;
  party_id: string;
  /** The party name that was compared. */
  name_screened: string;
  entry: ListEntry;
  /** 0..1 as a decimal string ("0.94"); exact = "1.00". */
  score: string;
  match_type: MatchType;
  status: MatchStatus;
  decided_by: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  reason: string | null;
  version: number;
}

/** MOCK: GET /screenings/{screening_id}. */
export interface ScreeningDetail extends Screening {
  matches: ScreeningMatch[];
}

export interface ScreeningFilters {
  q?: string;
  status?: ScreeningStatus;
  party_id?: string;
  trigger?: ScreeningTrigger;
  list?: ScreeningListCode;
  /** Only screenings with undecided matches (the "Needs a decision" view). */
  has_pending?: boolean;
  /** ISO date bounds on screened_at. */
  from?: string;
  to?: string;
}

/** MOCK: body of POST /parties/{party_id}/screenings (screen now, by hand). */
export interface ScreeningRun {
  context?: ScreeningContext | null;
}

/** MOCK: body of POST /screening-matches/{match_id}/decide. Reason ≥ 10 characters (DECISION_REASON_MIN). */
export interface MatchDecide {
  decision: MatchDecision;
  reason: string;
}

/* ================================================================== */
/* insurance (INS-01)                                                  */
/* ================================================================== */

export type PolicyKind = "marine_open" | "marine_single" | "credit";
/** Computed from validity: upcoming → active → expiring (≤ 30 days) → expired. */
export type PolicyStatus = "upcoming" | "active" | "expiring" | "expired";
export type CoverClause = "icc_a" | "icc_b" | "icc_c" | "icc_air" | "war" | "strikes";
export type BuyerLimitStatus = "approved" | "pending" | "refused" | "cancelled";

export interface Deductible {
  kind: "amount" | "percent";
  /** For kind "amount": the excess per claim, in the policy currency. */
  amount: string | null;
  /** For kind "percent": percent of the insured value (decimal string, "0.5"). */
  percent: string | null;
}

/** Credit insurance: the insurer's limit on one buyer. */
export interface BuyerLimit {
  id: string;
  party_id: string;
  party_name: string;
  country: string;
  limit: Money;
  status: BuyerLimitStatus;
  valid_to: string | null;
}

export interface MarineTerms {
  clauses: CoverClause[];
  modes: TransportMode[];
  /** Largest insured value per shipment ("per bottom" limit). */
  per_shipment_limit: Money;
  /** Total insured value the policy covers in its period (open covers); null = no aggregate. */
  annual_limit: Money | null;
  /** Premium rate in percent of the insured value ("0.0750"). */
  rate_pct: string;
  min_premium: Money | null;
  deductible: Deductible;
  /** Uplift over CIF/CIP value; Incoterms 2020 CIF/CIP minimum is 10. */
  uplift_pct: string;
  /** Days after departure a declaration may still be made; 0 = before departure. */
  declare_within_days: number;
  /** Days from discovery to notify a loss. */
  notice_days: number;
}

export interface CreditTerms {
  /** Percent of an insured loss the insurer pays ("90"). */
  insured_pct: string;
  max_credit_days: number;
  /** Days after the original due date to notify a threatened loss (overdue). */
  notification_days: number;
  /** Days after notification before a claim can be filed (protracted default). */
  waiting_days: number;
  /** Buyers the workspace may cover on its own judgement, up to this amount. */
  discretionary_limit: Money | null;
  buyer_limits: BuyerLimit[];
}

/** MOCK: GET /insurance-policies/{policy_id}. */
export interface InsurancePolicy {
  id: string;
  kind: PolicyKind;
  policy_no: string;
  insurer_party_id: string | null;
  insurer_name: string;
  broker_name: string | null;
  currency: string;
  valid_from: string;
  valid_to: string;
  status: PolicyStatus;
  marine: MarineTerms | null;
  credit: CreditTerms | null;
  notes: string | null;
  /** Usage under the policy (open covers): sum of declared insured values in the period. */
  declared_total: Money;
  declarations_count: number;
  open_claims_count: number;
  version: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PolicyFilters {
  q?: string;
  kind?: PolicyKind;
  status?: PolicyStatus;
  include_archived?: boolean;
}

/** MOCK: body of POST /insurance-policies. `status`, usage and audit fields are the server's. */
export interface PolicyCreate {
  kind: PolicyKind;
  policy_no: string;
  insurer_party_id?: string | null;
  insurer_name: string;
  broker_name?: string | null;
  currency: string;
  valid_from: string;
  valid_to: string;
  marine?: MarineTerms | null;
  credit?: Omit<CreditTerms, "buyer_limits"> & { buyer_limits?: Omit<BuyerLimit, "id">[] } | null;
  notes?: string | null;
}

export type PolicyUpdate = Partial<Omit<PolicyCreate, "kind">>;

export type DeclarationStatus = "draft" | "declared" | "certified" | "cancelled";

/** MOCK: GET /insurance-declarations/{declaration_id} — one shipment declared under an open policy. */
export interface InsuranceDeclaration {
  id: string;
  ref: string;
  policy_id: string;
  policy_no: string;
  shipment_id: string;
  shipment_ref: string;
  buyer_name: string;
  origin: string;
  destination: string;
  mode: TransportMode;
  departure_date: string;
  goods_description: string;
  incoterm: string;
  /** Commercial invoice value (what the Incoterm includes). */
  invoice_value: Money;
  /** Freight when the Incoterm doesn't include it (FOB/FCA/EXW); else null. */
  freight: Money | null;
  /** CIF/CIP value the insured value builds on. */
  cif_value: Money;
  uplift_pct: string;
  insured_value: Money;
  rate_pct: string;
  premium: Money;
  status: DeclarationStatus;
  certificate_no: string | null;
  declared_at: string | null;
  declared_by_name: string | null;
  /** Declared after the policy's window (`declare_within_days`). */
  late: boolean;
  cancel_reason: string | null;
  version: number;
  archived_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeclarationFilters {
  q?: string;
  policy_id?: string;
  shipment_id?: string;
  status?: DeclarationStatus;
}

/** MOCK: body of POST /insurance-declarations (values computed server-side from the policy). */
export interface DeclarationCreate {
  policy_id: string;
  shipment_id: string;
  shipment_ref: string;
  buyer_name: string;
  origin: string;
  destination: string;
  mode: TransportMode;
  departure_date: string;
  goods_description: string;
  incoterm: string;
  invoice_value: Money;
  freight?: Money | null;
  /** Defaults to the policy's uplift. */
  uplift_pct?: string | null;
}

export type DeclarationUpdate = Partial<Omit<DeclarationCreate, "policy_id" | "shipment_id">>;

/** MOCK: body of POST /insurance-declarations/{declaration_id}/transitions. */
export type DeclarationTransition =
  | { to: "declared" }
  | { to: "certified"; certificate_no: string }
  | { to: "cancelled"; reason: string };
