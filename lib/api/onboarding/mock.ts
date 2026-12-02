import { bankAccountsTable } from "@/lib/api/bank-accounts/mock";
import { importsTable } from "@/lib/api/data-imports/mock";
import { providersTable } from "@/lib/api/integrations/mock";
import { invitationsTable, membersTable } from "@/lib/api/members/mock";
import { act, audit, checkIfMatch, invalidField, nowIso, onMockReset, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import { companyGaps } from "@/lib/api/workspace/logic";
import { mockTenant } from "@/lib/api/workspace/mock";
import type { OnboardingApi, OnboardingState, StepKey, TradeLane } from "./api";
import { derivedStatus, laneErrors, STEPS } from "./logic";

interface Stored {
  skipped: Set<StepKey>;
  lanes: TradeLane[];
  completed_at: string | null;
  dismissed: boolean;
  firsts: { first_quote: boolean; first_shipment: boolean; first_document: boolean };
  version: number;
}

/** Meridian finished onboarding a while ago; lanes picked, quotes sent, no shipment opened yet in this demo. */
function seed(): Stored {
  return {
    skipped: new Set(["connect"]),
    lanes: [
      { product_category: "chemicals", hs_prefix: "29", destination_country: "DE", incoterm: "CIF", transport_mode: "sea" },
      { product_category: "chemicals", hs_prefix: "29", destination_country: "US", incoterm: "FOB", transport_mode: "sea" },
      { product_category: "food", hs_prefix: "0909", destination_country: "AE", incoterm: "CFR", transport_mode: "sea" },
    ],
    completed_at: new Date(Date.now() - 60 * 86_400_000).toISOString(),
    dismissed: false,
    firsts: { first_quote: true, first_shipment: false, first_document: true },
    version: 5,
  };
}

let stored = seed();
onMockReset(() => {
  stored = seed();
});

/** Restart onboarding in the demo (the dev catalogue's "New workspace" path). */
export function resetMockOnboardingToNew(): void {
  stored = { skipped: new Set(), lanes: [], completed_at: null, dismissed: false, firsts: { first_quote: false, first_shipment: false, first_document: false }, version: 1 };
}

function state(): OnboardingState {
  const done = derivedStatus({
    companyComplete: !companyGaps(mockTenant()).filter((g) => g !== "logo").length,
    bankAccounts: bankAccountsTable.all().filter((a) => !a.archived_at).length,
    invitesOrMembers: membersTable.all().length + invitationsTable.all().filter((i) => i.status === "sent" || i.status === "pending").length,
    importsCompleted: importsTable.all().filter((i) => i.status === "completed").length,
    channelsConnected: providersTable.all().filter((p) => p.connections.some((c) => c.status === "active")).length,
    lanes: stored.lanes.length,
  });
  const steps = Object.fromEntries(STEPS.map((s) => [s.key, { status: done[s.key] ? "done" : stored.skipped.has(s.key) ? "skipped" : "todo", at: null }])) as OnboardingState["steps"];
  return {
    steps,
    trade_lanes: stored.lanes,
    completed_at: stored.completed_at,
    checklist: { dismissed: stored.dismissed, items: { ...stored.firsts, invite_team: done.team } },
    version: stored.version,
  };
}

export const onboardingMock: OnboardingApi = {
  state: () => respond(state()),
  update: (patch, ifMatch) =>
    act(() => {
      requirePermission("tenant:read");
      checkIfMatch(stored.version, ifMatch);
      if ("step" in patch) {
        const def = STEPS.find((s) => s.key === patch.step);
        if (!def) throw invalidField("step", "Unknown step.");
        if (patch.status === "skipped" && !def.optional) throw problem(409, `${def.label} can't be skipped: documents need it.`, { code: "step_required" });
        if (patch.status === "skipped") stored.skipped.add(patch.step);
        else stored.skipped.delete(patch.step);
      } else if ("trade_lanes" in patch) {
        requirePermission("settings:manage");
        patch.trade_lanes.forEach((l, i) => {
          const e = laneErrors(l);
          const [f] = Object.keys(e);
          if (f) throw invalidField(`trade_lanes.${i}.${f}`, e[f]);
        });
        stored.lanes = patch.trade_lanes;
      } else if ("checklist_dismissed" in patch) {
        stored.dismissed = patch.checklist_dismissed;
      } else if ("complete" in patch) {
        const s = state();
        const missing = STEPS.filter((x) => !x.optional && s.steps[x.key].status !== "done");
        if (missing.length) throw problem(409, `Finish ${missing.map((m) => m.label.toLowerCase()).join(" and ")} first.`, { code: "steps_left", details: { steps: missing.map((m) => m.key) } });
        stored.completed_at = stored.completed_at ?? nowIso();
        audit({ subject_type: "tenant", subject_id: null, action: "update", summary: "Finished setting up the workspace" });
      }
      stored.version += 1;
      return state();
    }),
};

/** Demo/test hook: mark a "first …" checklist item done (quotes, shipments and documents live in other modules). */
export function markMockFirst(key: "first_quote" | "first_shipment" | "first_document"): void {
  stored.firsts[key] = true;
}
