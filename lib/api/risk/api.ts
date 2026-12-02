/**
 * The risk data interface (Group R: SCR-01 screening log, INS-01 insurance policies and declarations). One method
 * per backend operation; the http adapter calls the backend, the mock adapter serves the in-memory demo with the
 * same rules. Every endpoint here is missing from openapi.json today (see http.ts `// MOCK:` lines).
 */
import type {
  DeclarationCreate,
  DeclarationFilters,
  DeclarationTransition,
  DeclarationUpdate,
  InsuranceDeclaration,
  InsurancePolicy,
  ListOpts,
  MatchDecide,
  Page,
  PolicyCreate,
  PolicyFilters,
  PolicyUpdate,
  Screening,
  ScreeningDetail,
  ScreeningFilters,
  ScreeningList,
  ScreeningMatch,
  ScreeningRun,
  WriteOpts,
} from "./types";

export interface RiskApi {
  /* screening (SCR-01; PTY-10 shows a party's slice) */
  /** GET /screening-lists — lists and their current versions. */
  listScreeningLists(opts?: { signal?: AbortSignal }): Promise<ScreeningList[]>;
  /** GET /screenings — every run across parties, newest first. */
  listScreenings(filters: ScreeningFilters, opts?: ListOpts): Promise<Page<Screening>>;
  /** GET /screenings/{screening_id} — with its matches. */
  getScreening(screeningId: string, opts?: { signal?: AbortSignal }): Promise<ScreeningDetail>;
  /** GET /parties/{party_id}/screenings — one party's runs (PTY-10). */
  listPartyScreenings(partyId: string, opts?: { signal?: AbortSignal }): Promise<Screening[]>;
  /** POST /parties/{party_id}/screenings — screen now against the current lists. */
  runScreening(partyId: string, body: ScreeningRun, opts?: WriteOpts): Promise<ScreeningDetail>;
  /** POST /screening-matches/{match_id}/decide — clear or confirm with a reason (screening:decide; If-Match). */
  decideMatch(matchId: string, body: MatchDecide, opts: WriteOpts): Promise<ScreeningMatch>;

  /* insurance policies (INS-01) */
  listPolicies(filters: PolicyFilters, opts?: ListOpts): Promise<Page<InsurancePolicy>>;
  getPolicy(policyId: string, opts?: { signal?: AbortSignal }): Promise<InsurancePolicy>;
  createPolicy(body: PolicyCreate, opts?: WriteOpts): Promise<InsurancePolicy>;
  updatePolicy(policyId: string, body: PolicyUpdate, opts: WriteOpts): Promise<InsurancePolicy>;
  /** DELETE archives; 409 has_dependents while live declarations or open claims use it. */
  archivePolicy(policyId: string, opts: WriteOpts): Promise<void>;

  /* per-shipment declarations (INS-01, SHP insurance panel, PRN-16) */
  listDeclarations(filters: DeclarationFilters, opts?: ListOpts): Promise<Page<InsuranceDeclaration>>;
  getDeclaration(declarationId: string, opts?: { signal?: AbortSignal }): Promise<InsuranceDeclaration>;
  createDeclaration(body: DeclarationCreate, opts?: WriteOpts): Promise<InsuranceDeclaration>;
  /** Drafts only. */
  updateDeclaration(declarationId: string, body: DeclarationUpdate, opts: WriteOpts): Promise<InsuranceDeclaration>;
  /** Drafts only; a declared one is cancelled with a transition. */
  archiveDeclaration(declarationId: string, opts: WriteOpts): Promise<void>;
  /** declare (sends it to the insurer: the person's click is the approval) · certify · cancel. */
  transitionDeclaration(declarationId: string, body: DeclarationTransition, opts: WriteOpts): Promise<InsuranceDeclaration>;
}
