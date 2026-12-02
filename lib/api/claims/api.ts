/**
 * The claims data interface (CLM-01 register, CLM-02 record). One method per backend operation; http calls the
 * backend, mock serves the in-memory demo with the same rules. Nothing here is in openapi.json yet.
 *
 * Who may do what: trade:write creates, edits and moves claims; `claims:settle` (owner, finance) records
 * settlements and recoveries and approves payouts — a refund or write-off is approved by a second person.
 */
import type {
  Claim,
  ClaimBoard,
  ClaimCreate,
  ClaimDetail,
  ClaimFilters,
  ClaimGroupBy,
  ClaimTransition,
  ClaimUpdate,
  EvidenceInput,
  ListOpts,
  Page,
  RecoveryInput,
  SettlementDecision,
  SettlementInput,
  WriteOpts,
} from "./types";

export interface ClaimsApi {
  /** GET /claims — newest first. */
  list(filters: ClaimFilters, opts?: ListOpts): Promise<Page<Claim>>;
  /** GET /claims?group_by= — the board (counts and claimed totals per currency for each group). */
  board(groupBy: ClaimGroupBy, filters: ClaimFilters & { show_empty?: boolean }, opts?: { signal?: AbortSignal }): Promise<ClaimBoard>;
  /** GET /claims/{claim_id}. */
  get(claimId: string, opts?: { signal?: AbortSignal }): Promise<ClaimDetail>;
  /** POST /claims — starts as a draft. */
  create(body: ClaimCreate, opts?: WriteOpts): Promise<ClaimDetail>;
  /** PATCH /claims/{claim_id} (If-Match) — until settled, rejected or withdrawn. */
  update(claimId: string, body: ClaimUpdate, opts: WriteOpts): Promise<ClaimDetail>;
  /** DELETE /claims/{claim_id} (If-Match) — archives drafts and closed claims; 409 has_dependents for a linked credit note. */
  archive(claimId: string, opts: WriteOpts): Promise<void>;
  /** POST /claims/{claim_id}/transitions (If-Match) — lodge, survey, negotiate, agree, reject, withdraw. */
  transition(claimId: string, body: ClaimTransition, opts: WriteOpts): Promise<ClaimDetail>;
  /** PUT /claims/{claim_id}/settlement (If-Match) — settles, or waits for a second person's approval for payouts. */
  settle(claimId: string, body: SettlementInput, opts: WriteOpts): Promise<ClaimDetail>;
  /** POST /claims/{claim_id}/settlement/decide (If-Match) — approve or reject a pending payout. */
  decideSettlement(claimId: string, body: SettlementDecision, opts: WriteOpts): Promise<ClaimDetail>;
  /** POST /claims/{claim_id}/recoveries — money recovered from an insurer, carrier or supplier. */
  addRecovery(claimId: string, body: RecoveryInput, opts?: WriteOpts): Promise<ClaimDetail>;
  /** POST /claims/{claim_id}/evidence (multipart). */
  addEvidence(claimId: string, body: EvidenceInput, opts?: WriteOpts): Promise<ClaimDetail>;
  /** DELETE /claims/{claim_id}/evidence/{evidence_id} — drafts only; the survey report can't be removed. */
  removeEvidence(claimId: string, evidenceId: string): Promise<ClaimDetail>;
}
