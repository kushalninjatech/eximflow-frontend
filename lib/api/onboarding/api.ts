/**
 * Onboarding (ONB-01…08). Each step writes through its own domain's real endpoints (workspace, registrations,
 * bank accounts, invitations, imports, integrations, country packs, rule packs). What the API doesn't hold yet
 * is the wizard's own progress (skips, the trade lanes picked, the getting-started checklist being dismissed):
 * `GET/PATCH /workspace/onboarding`, not in openapi.json, marked `// MOCK:`.
 */
import type { Schema } from "@/lib/api/core/typed";

export type StepKey = "company" | "bank" | "team" | "import" | "connect" | "lanes";
export type StepStatus = "todo" | "done" | "skipped";
export type ChecklistKey = "first_quote" | "first_shipment" | "first_document" | "invite_team";

export interface TradeLane {
  product_category: Schema<"ProductCategory">;
  /** Optional HS chapter/heading the lane is about ("29", "0909"). */
  hs_prefix: string | null;
  destination_country: string;
  incoterm: Schema<"app__core__rules_constants__IncotermCode"> | null;
  transport_mode: Schema<"app__core__shipment_constants__TransportMode">;
}

export interface OnboardingState {
  steps: Record<StepKey, { status: StepStatus; at: string | null }>;
  trade_lanes: TradeLane[];
  completed_at: string | null;
  checklist: { dismissed: boolean; items: Record<ChecklistKey, boolean> };
  version: number;
}

export type OnboardingPatch =
  | { step: StepKey; status: "skipped" | "todo" }
  | { trade_lanes: TradeLane[] }
  | { checklist_dismissed: boolean }
  | { complete: true };

export interface OnboardingApi {
  state(): Promise<OnboardingState>;
  update(patch: OnboardingPatch, ifMatch: string): Promise<OnboardingState>;
}
