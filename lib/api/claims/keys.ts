/**
 * Query keys for claims (`["claims", "list" | "board" | "detail", …]`) and live-update rules: a claim event
 * refreshes the register and the record, plus its policy's open-claims count and the shipment's claims panel.
 */
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { StreamEvent } from "@/lib/api/stream/types";
import type { ClaimFilters, ClaimGroupBy } from "./types";

export const claimsKeys = {
  all: ["claims"] as const,
  lists: () => ["claims", "list"] as const,
  list: (filters: ClaimFilters, limit?: number) => ["claims", "list", { ...filters, ...(limit ? { limit } : {}) }] as const,
  boards: () => ["claims", "board"] as const,
  board: (groupBy: ClaimGroupBy, filters: ClaimFilters & { show_empty?: boolean }) => ["claims", "board", groupBy, filters] as const,
  detail: (id: string) => ["claims", "detail", id] as const,
};

export function claimEventKeys(e: Pick<StreamEvent, "type" | "subject_id" | "payload">): (readonly unknown[])[] {
  if (!e.type.startsWith("claim.")) return [];
  const p = e.payload ?? {};
  const keys: (readonly unknown[])[] = [claimsKeys.lists(), claimsKeys.boards()];
  if (e.subject_id) keys.push(claimsKeys.detail(e.subject_id));
  if (typeof p.policy_id === "string") keys.push(["insurance-policies", "detail", p.policy_id]);
  if (typeof p.shipment_id === "string") keys.push(["shipments", "detail", p.shipment_id]);
  return keys;
}

let registered = false;

export function registerClaimsStream(): void {
  if (registered) return;
  registered = true;
  registerStreamInvalidation("claim.", (e) => claimEventKeys(e));
}
