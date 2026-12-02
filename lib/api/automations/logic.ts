/** Automations page logic (AI-06): joins automations with their AI switches, desk grouping and page totals. Pure. */
import { deskOf, type AutomationKey, type DeskKey } from "@/lib/api/autonomy/catalogue";
import { addDecimal, divideDecimal, ratioToPercent } from "@/lib/api/autonomy/logic/decimal";
import type { AIFeaturesRead, AutomationRead } from "./types";

export interface AutomationView {
  automation: AutomationRead;
  desk: DeskKey | null;
  /** Its feature switch is off (paused); the manual twin carries on. */
  paused: boolean;
  /** Why it's off, from the API ("AI is off for this workspace"). */
  pausedReason: string | null;
  /** Whether an admin can turn it on here (false when the deployment has it off). */
  canResume: boolean;
  manual: string | null;
  accuracyPercent: number | null;
  approvedAsIsPercent: number | null;
  suggestions: number;
}

export function automationViews(list: readonly AutomationRead[], features: AIFeaturesRead | null | undefined): AutomationView[] {
  return list.map((a) => {
    const f = features?.features.find((x) => x.key === a.key) ?? null;
    const enabled = f ? f.enabled : true;
    return {
      automation: a,
      desk: deskOf({ automation: a.key }),
      paused: !enabled,
      pausedReason: f && !f.enabled ? f.reason_label : null,
      canResume: f ? f.can_enable && f.deployment_enabled : true,
      manual: f?.manual ?? null,
      accuracyPercent: ratioToPercent(a.stats.accuracy),
      approvedAsIsPercent: ratioToPercent(a.stats.approved_as_is),
      suggestions: a.policies.filter((p) => p.suggestion).length,
    };
  });
}

export interface AutomationsSummary {
  today: number;
  pending: number;
  automatic: number;
  decided: number;
  /** Decision-weighted approve rate across automations, exact ("0.9213"). */
  accuracy: string | null;
  paused: number;
}

export function automationsSummary(views: readonly AutomationView[]): AutomationsSummary {
  const sum = (f: (v: AutomationView) => number) => views.reduce((s, v) => s + f(v), 0);
  const decided = sum((v) => v.automation.stats.decided);
  const good = addDecimal(views.map((v) => (v.automation.stats.accuracy ? multiplyRatio(v.automation.stats.accuracy, v.automation.stats.decided) : "0")), 4);
  return {
    today: sum((v) => v.automation.stats.today),
    pending: sum((v) => v.automation.stats.pending),
    automatic: sum((v) => v.automation.stats.automatic),
    decided,
    accuracy: decided ? divideDecimal(good, decided, 4) : null,
    paused: views.filter((v) => v.paused).length,
  };
}

function multiplyRatio(ratio: string, n: number): string {
  // ratio × n exactly: ratio has ≤ 4 places, so scale by 10^4 in integers.
  const [i, f = ""] = ratio.split(".");
  const units = BigInt(i + (f + "0000").slice(0, 4)) * BigInt(n);
  const s = units.toString().padStart(5, "0");
  return `${s.slice(0, -4)}.${s.slice(-4)}`;
}

/** Automations grouped by the desk that plans over them (Purser and Smart inbox under "other"). */
export function byDesk(views: readonly AutomationView[]): { desk: DeskKey | "other"; items: AutomationView[] }[] {
  const order: (DeskKey | "other")[] = ["documentation", "logistics", "collections", "sales", "other"];
  return order.map((desk) => ({ desk, items: views.filter((v) => (v.desk ?? "other") === desk) })).filter((g) => g.items.length);
}

export function isAutomationKey(k: string): k is AutomationKey {
  return ["smart_inbox", "document_reading", "document_check", "document_drafting", "follow_ups", "freight_quotes", "live_tracking", "collections", "purser"].includes(k);
}
