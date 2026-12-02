/** Onboarding (ONB-01…08): step order, progress, trade lanes → rule-engine facts and packs to enable. */
import type { ShipmentFacts } from "@/lib/api/rule-packs/engine";
import { EU_MEMBERS } from "@/lib/api/rule-packs/engine";
import type { ChecklistKey, OnboardingState, StepKey, StepStatus, TradeLane } from "./api";
import { tSetup } from "@/lib/api/setup/copy";

export const STEPS: readonly { key: StepKey; id: string; label: string; optional: boolean }[] = [
  { key: "company", id: "ONB-01", label: "Company details", optional: false },
  { key: "bank", id: "ONB-02", label: "Bank account", optional: false },
  { key: "team", id: "ONB-03", label: "Team", optional: true },
  { key: "import", id: "ONB-04", label: "Import data", optional: true },
  { key: "connect", id: "ONB-05", label: "Email and WhatsApp", optional: true },
  { key: "lanes", id: "ONB-06", label: "Trade lanes", optional: true },
];

export const CHECKLIST: readonly { key: ChecklistKey; label: string; href: string }[] = [
  { key: "first_quote", label: "Send your first quotation", href: "/quotations/new" },
  { key: "first_shipment", label: "Open your first shipment", href: "/shipments/new" },
  { key: "first_document", label: "Generate your first document", href: "/documents" },
  { key: "invite_team", label: "Invite your team", href: "/settings/users" },
];

export function stepStatus(s: OnboardingState, key: StepKey): StepStatus {
  return s.steps[key].status;
}

/** The first step still to do (or "ready" when every step is done or skipped). */
export function currentStep(s: OnboardingState): StepKey | "ready" {
  return STEPS.find((x) => s.steps[x.key].status === "todo")?.key ?? "ready";
}

/** Required steps must be done (not skipped) before "Finish". */
export function canFinish(s: OnboardingState): boolean {
  return STEPS.filter((x) => !x.optional).every((x) => s.steps[x.key].status === "done");
}

export function progressPct(s: OnboardingState): number {
  const settled = STEPS.filter((x) => s.steps[x.key].status !== "todo").length;
  return Math.round((settled / STEPS.length) * 100);
}

export function checklistLeft(s: OnboardingState): number {
  return CHECKLIST.filter((c) => !s.checklist.items[c.key]).length;
}

/** Show the ONB-08 panel on Home: onboarding finished, not dismissed, something left. */
export function showChecklist(s: OnboardingState): boolean {
  return !!s.completed_at && !s.checklist.dismissed && checklistLeft(s) > 0;
}

/** Engine facts for a lane, from the home country (export direction). */
export function laneFacts(lane: TradeLane, home: string): ShipmentFacts {
  return {
    origin_country: home,
    destination_country: lane.destination_country,
    trade_direction: "export",
    transport_mode: lane.transport_mode,
    incoterm: lane.incoterm,
    hs_codes: lane.hs_prefix ? [lane.hs_prefix.padEnd(6, "0")] : [],
    product_categories: [lane.product_category],
    product_flags: lane.product_category === "food" ? ["food"] : [],
    packing_materials: [],
    preference_claimed: false,
  };
}

/** The destination country packs a set of lanes needs enabled (EU members share "EU"). */
export function packsForLanes(lanes: readonly TradeLane[], home: string, known: readonly string[]): string[] {
  const codes = lanes.map((l) => ((EU_MEMBERS as readonly string[]).includes(l.destination_country) ? "EU" : l.destination_country));
  return [...new Set(codes)].filter((c) => c !== home && known.includes(c)).sort();
}

export function laneKey(l: TradeLane): string {
  return `${l.product_category}|${l.hs_prefix ?? ""}|${l.destination_country}|${l.incoterm ?? ""}|${l.transport_mode}`;
}

export function laneErrors(l: Partial<TradeLane>): Record<string, string> {
  const e: Record<string, string> = {};
  if (!l.product_category) e.product_category = tSetup("logic.onboarding.product");
  if (!l.destination_country || !/^[A-Z]{2}$/.test(l.destination_country)) e.destination_country = tSetup("logic.onboarding.destination");
  if (l.hs_prefix && !/^\d{2,8}$/.test(l.hs_prefix)) e.hs_prefix = tSetup("logic.onboarding.hs");
  return e;
}

/** Facts the wizard derives from the other domains' data (each step is done when its data exists). */
export interface StepEvidence {
  companyComplete: boolean;
  bankAccounts: number;
  invitesOrMembers: number;
  importsCompleted: number;
  channelsConnected: number;
  lanes: number;
}

export function derivedStatus(evidence: StepEvidence): Record<StepKey, boolean> {
  return {
    company: evidence.companyComplete,
    bank: evidence.bankAccounts > 0,
    team: evidence.invitesOrMembers > 1,
    import: evidence.importsCompleted > 0,
    connect: evidence.channelsConnected > 0,
    lanes: evidence.lanes > 0,
  };
}
