/**
 * Claims (Group R: CLM-01 register, CLM-02 record): quality, quantity, transit-damage and credit-insurance claims,
 * received from buyers or filed with insurers, carriers and suppliers.
 *
 *   import { useClaims, useClaim, useTransitionClaim, type Claim } from "@/lib/api/claims";
 *   import { transitionIssues, claimDeadlines, netOf, registerSummary } from "@/lib/api/claims/logic";
 */
export type * from "./types";
export type { ClaimsApi } from "./api";
export { claimsApi } from "./adapter";
export { httpClaimsApi } from "./http";
export { mockClaimsApi } from "./mock/adapter";
export { resetClaimsMock, EVIDENCE_MAX_BYTES, EVIDENCE_TYPES } from "./mock/state";
export { claimsKeys, claimEventKeys, registerClaimsStream } from "./keys";
export * from "./hooks";
