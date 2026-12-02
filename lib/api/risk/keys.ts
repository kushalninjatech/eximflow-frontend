/**
 * Query keys for the risk domain on the core convention (`[domain, "list" | "detail", …]`), and the live-update
 * rules: a screening or decision refreshes the log, the party's slice and the hold banners; declarations refresh
 * their policy's usage and the shipment's insurance panel.
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { StreamEvent } from "@/lib/api/stream/types";
import type { DeclarationFilters, PolicyFilters, ScreeningFilters } from "./types";

export const riskKeys = {
  screenings: ["screenings"] as const,
  screeningLists: () => ["screenings", "lists"] as const,
  screeningList: (filters: ScreeningFilters) => ["screenings", "list", filters] as const,
  screening: (id: string) => ["screenings", "detail", id] as const,
  /** A party's screenings live under the parties domain so the party record refreshes with them. */
  partyScreenings: (partyId: string) => ["parties", "detail", partyId, "screenings"] as const,
  policies: ["insurance-policies"] as const,
  policyList: (filters: PolicyFilters) => ["insurance-policies", "list", filters] as const,
  policy: (id: string) => ["insurance-policies", "detail", id] as const,
  declarations: ["insurance-declarations"] as const,
  declarationList: (filters: DeclarationFilters) => ["insurance-declarations", "list", filters] as const,
  declaration: (id: string) => ["insurance-declarations", "detail", id] as const,
};

export function riskEventKeys(e: Pick<StreamEvent, "type" | "subject_id" | "payload">): (readonly unknown[])[] {
  const p = e.payload ?? {};
  const partyId = typeof p.party_id === "string" ? p.party_id : null;
  const shipmentId = typeof p.shipment_id === "string" ? p.shipment_id : null;
  const policyId = typeof p.policy_id === "string" ? p.policy_id : null;
  if (e.type.startsWith("screening")) {
    return [riskKeys.screenings, ...(partyId ? [riskKeys.partyScreenings(partyId), ["parties", "detail", partyId] as const] : [])];
  }
  if (e.type.startsWith("insurance_policy.")) return [riskKeys.policies];
  if (e.type.startsWith("insurance_declaration.")) {
    return [riskKeys.declarations, ...(policyId ? [riskKeys.policy(policyId)] : [riskKeys.policies]), ...(shipmentId ? [["shipments", "detail", shipmentId] as const] : [])];
  }
  return [];
}

export const RISK_STREAM_PREFIXES = ["screening.", "screening_match.", "insurance_policy.", "insurance_declaration."] as const;

let registered = false;

/** Register the risk rules with the live-update registry (idempotent). */
export function registerRiskStream(): void {
  if (registered) return;
  registered = true;
  for (const prefix of RISK_STREAM_PREFIXES) registerStreamInvalidation(prefix, (e) => riskEventKeys(e));
}
