/**
 * Synthetic autonomy data for the demo workspace (Meridian Exports, trading worldwide): policies with their
 * earned-autonomy stats, gate evidence, shadow-mode accuracy and disagreement samples. Times are relative to now.
 */
import { DAY, HOUR, MIN, dayFromNow, fromNow } from "@/lib/api/core/mock";
import { DEMO_IDENTITIES } from "@/lib/auth/demo";
import { AUTOMATION_KEYS, DESK_KEYS, type ActionType, type AutomationKey, type AutonomyLevel, type RecipientClass } from "../catalogue";
import { AUTOMATION_NAMES, DESK_NAMES } from "../labels";
import { wilson } from "../logic/stats";
import type { AccuracyMetric, AiWorkspaceSettings, GateEvidence, JobAccuracy, JobKey, MeasuredRate, ShadowSample, ShadowVerdict } from "../types";
import type { PolicyStats } from "../types";
import { fixtureId } from "./actor";

export const ASHA = DEMO_IDENTITIES.demo_owner;
export const VIKRAM = DEMO_IDENTITIES.demo_admin;
export const PRIYA = DEMO_IDENTITIES.demo_ops;

/** Policy ids, so other mocks (approvals, desks) can point at the policy that routed an item. */
export const POLICY_IDS = {
  remindersForwarders: fixtureId(0xb0, 1),
  remindersSuppliers: fixtureId(0xb0, 2),
  remindersOther: fixtureId(0xb0, 3),
  messagesForwarders: fixtureId(0xb0, 4),
  buyerUpdates: fixtureId(0xb0, 5),
  trackingMessages: fixtureId(0xb0, 6),
  paymentReminders: fixtureId(0xb0, 7),
  amendmentsForwarders: fixtureId(0xb0, 8),
  amendmentsSuppliers: fixtureId(0xb0, 9),
  shippingInstructions: fixtureId(0xb0, 10),
  documentsToCustomers: fixtureId(0xb0, 11),
  inboxReplies: fixtureId(0xb0, 12),
  freightChoice: fixtureId(0xb0, 13),
  finalizeRead: fixtureId(0xb0, 14),
  brokerCorrections: fixtureId(0xb0, 15),
} as const;

export interface PolicyRow {
  id: string;
  automation: AutomationKey;
  action_type: ActionType;
  recipient_class: RecipientClass;
  level: AutonomyLevel;
  conditions: Record<string, unknown>;
  confidence_threshold: string | null;
  stats: PolicyStats;
  version: number;
  updated_at: string;
  updated_by: string | null;
  demoted_at: string | null;
  demoted_reason: PolicyRowDemotion;
  max_auto_per_day: number | null;
}
type PolicyRowDemotion = "wrong_recipient" | "wrong_record" | "wrong_fact" | "wrong_language" | "scan_blocked" | null;

function stats(consecutive: number, asIs: number, edited: number, rejected: number, lastRejectionDaysAgo: number | null, lastDecisionHoursAgo: number | null, lastWasRejection = false): PolicyStats {
  const lastDecision = lastDecisionHoursAgo === null ? null : fromNow(-lastDecisionHoursAgo * HOUR);
  return {
    consecutive_approved_as_is: consecutive,
    approved_as_is_total: asIs,
    edited_total: edited,
    rejected_total: rejected,
    last_rejection_at: lastWasRejection ? lastDecision : lastRejectionDaysAgo === null ? null : fromNow(-lastRejectionDaysAgo * DAY),
    last_decision_at: lastDecision,
  };
}

function row(id: string, automation: AutomationKey, action: ActionType, rc: RecipientClass, level: AutonomyLevel, s: PolicyStats, o: Partial<PolicyRow> = {}): PolicyRow {
  return {
    id,
    automation,
    action_type: action,
    recipient_class: rc,
    level,
    conditions: {},
    confidence_threshold: null,
    stats: s,
    version: 1,
    updated_at: fromNow(-20 * DAY),
    updated_by: ASHA.userId,
    demoted_at: null,
    demoted_reason: null,
    max_auto_per_day: null,
    ...o,
  };
}

export function policyFixtures(): PolicyRow[] {
  const P = POLICY_IDS;
  return [
    row(P.remindersForwarders, "follow_ups", "send_reminder", "regular_forwarder", "act_then_tell", stats(46, 212, 9, 2, 41, 3), {
      conditions: { channels: ["email"] },
      version: 4,
      updated_at: fromNow(-12 * DAY),
      max_auto_per_day: 20,
    }),
    row(P.remindersSuppliers, "follow_ups", "send_reminder", "supplier", "ask_if_unsure", stats(23, 64, 6, 1, 30, 5), {
      confidence_threshold: "0.92",
      version: 3,
      updated_at: fromNow(-9 * DAY),
      updated_by: VIKRAM.userId,
    }),
    row(P.remindersOther, "follow_ups", "send_reminder", "other", "always_ask", stats(31, 58, 4, 0, null, 8), { updated_by: null, updated_at: fromNow(-60 * DAY) }),
    row(P.messagesForwarders, "follow_ups", "send_message", "regular_forwarder", "always_ask", stats(7, 33, 11, 3, 6, 26), { updated_by: null, updated_at: fromNow(-45 * DAY) }),
    row(P.buyerUpdates, "live_tracking", "send_buyer_update", "customer", "ask_if_unsure", stats(12, 88, 7, 1, 19, 2), {
      conditions: { party_ids: [fixtureId(0xc0, 1), fixtureId(0xc0, 4)] },
      confidence_threshold: "0.95",
      version: 2,
      updated_at: fromNow(-19 * DAY),
    }),
    row(P.trackingMessages, "live_tracking", "send_message", "regular_forwarder", "always_ask", stats(0, 14, 5, 2, null, 30, true), { updated_by: null, updated_at: fromNow(-50 * DAY) }),
    row(P.paymentReminders, "collections", "send_payment_reminder", "customer", "ask_if_unsure", stats(0, 41, 8, 2, null, 20, true), {
      conditions: { max_amount: "25000", currency: "USD" },
      version: 3,
      updated_at: fromNow(-16 * DAY),
    }),
    row(P.amendmentsForwarders, "document_check", "request_amendment", "regular_forwarder", "always_ask", stats(18, 47, 12, 3, 11, 4), { updated_by: null, updated_at: fromNow(-70 * DAY) }),
    row(P.amendmentsSuppliers, "document_check", "request_amendment", "supplier", "always_ask", stats(4, 19, 6, 1, 8, 40), { updated_by: null, updated_at: fromNow(-70 * DAY) }),
    row(P.shippingInstructions, "document_drafting", "submit_shipping_instructions", "regular_forwarder", "always_ask", stats(2, 37, 3, 1, 3, 30), {
      version: 5,
      updated_at: fromNow(-3 * DAY),
      updated_by: null,
      demoted_at: fromNow(-3 * DAY),
      demoted_reason: "wrong_fact",
    }),
    row(P.documentsToCustomers, "document_drafting", "send_document", "customer", "always_ask", stats(9, 26, 9, 2, 14, 12), { updated_by: null, updated_at: fromNow(-70 * DAY) }),
    row(P.inboxReplies, "smart_inbox", "send_message", "customer", "always_ask", stats(24, 71, 18, 4, 22, 1), { updated_by: null, updated_at: fromNow(-70 * DAY) }),
    row(P.freightChoice, "freight_quotes", "select_freight_quote", "regular_forwarder", "always_ask", stats(6, 22, 2, 3, 10, 50), { updated_by: null, updated_at: fromNow(-70 * DAY) }),
    row(P.finalizeRead, "document_reading", "finalize_document", "other", "ask_if_unsure", stats(14, 302, 21, 2, 25, 6), {
      confidence_threshold: "0.97",
      version: 2,
      updated_at: fromNow(-33 * DAY),
      updated_by: VIKRAM.userId,
    }),
    row(P.brokerCorrections, "collections", "request_amendment", "other", "always_ask", stats(3, 8, 2, 0, null, 90), { updated_by: null, updated_at: fromNow(-70 * DAY) }),
  ];
}

/* ------------------------------------------------------------------ gate evidence per action × class */

export function evidenceFixtures(): Record<string, GateEvidence> {
  return {
    "send_reminder:regular_forwarder": { samples: 221, lower_bound: "0.9612", critical_errors: 0, last_critical_at: null, golden_pass5: "0.9940" },
    "send_reminder:supplier": { samples: 41, lower_bound: "0.9180", critical_errors: 0, last_critical_at: null, golden_pass5: "0.9920" },
    "send_reminder:other": { samples: 62, lower_bound: "0.9530", critical_errors: 0, last_critical_at: null, golden_pass5: "0.9910" },
    "send_buyer_update:customer": { samples: 96, lower_bound: "0.9560", critical_errors: 0, last_critical_at: null, golden_pass5: "0.9960" },
    "send_payment_reminder:customer": { samples: 51, lower_bound: "0.8710", critical_errors: 1, last_critical_at: fromNow(-20 * HOUR), golden_pass5: "0.9950" },
    "submit_shipping_instructions:regular_forwarder": { samples: 41, lower_bound: "0.8530", critical_errors: 1, last_critical_at: fromNow(-3 * DAY), golden_pass5: "0.9970" },
    "send_message:regular_forwarder": { samples: 47, lower_bound: "0.5810", critical_errors: 0, last_critical_at: null, golden_pass5: null },
    "send_message:customer": { samples: 93, lower_bound: "0.6620", critical_errors: 2, last_critical_at: fromNow(-22 * DAY), golden_pass5: null },
    "request_amendment:regular_forwarder": { samples: 62, lower_bound: "0.6490", critical_errors: 0, last_critical_at: null, golden_pass5: null },
    "finalize_document:other": { samples: 325, lower_bound: "0.9050", critical_errors: 0, last_critical_at: null, golden_pass5: null },
  };
}

/* ------------------------------------------------------------------ accuracy (shadow mode + approvals) */

function rate(successes: number, n: number): MeasuredRate {
  const w = wilson(successes, n);
  return { value: w.rate, n: w.n, lower: w.lower, upper: w.upper };
}

function trend(base: number, days = 14): JobAccuracy["trend"] {
  return Array.from({ length: days }, (_, i) => {
    const wobble = ((i * 37) % 7) / 200 - 0.015;
    const v = Math.max(0, Math.min(1, base + wobble + i * 0.001));
    return { day: dayFromNow(i - days + 1), value: v.toFixed(4), n: 6 + ((i * 5) % 9) };
  });
}

interface JobSeed {
  mode: JobAccuracy["mode"];
  metrics: Partial<Record<AccuracyMetric, [number, number]>>;
  verdicts?: Partial<Record<ShadowVerdict, number>>;
  critical?: number;
  lastCriticalDays?: number;
  shadowDays?: number;
}

const JOB_SEEDS: Record<JobKey, JobSeed> = {
  smart_inbox: { mode: "on", metrics: { approve_as_is: [71, 93], coverage: [612, 680] }, critical: 2, lastCriticalDays: 22 },
  document_reading: { mode: "on", metrics: { field_accuracy: [4_812, 4_931], approve_as_is: [302, 325] } },
  document_check: { mode: "on", metrics: { precision_blocking: [118, 124], approve_as_is: [66, 81] } },
  document_drafting: { mode: "on", metrics: { approve_as_is: [63, 78] }, critical: 1, lastCriticalDays: 3 },
  follow_ups: { mode: "on", metrics: { approve_as_is: [334, 357], shadow_match: [188, 196] }, verdicts: { match: 188, partial: 4, miss: 3, false_positive: 1, no_human_action: 9 } },
  freight_quotes: { mode: "on", metrics: { approve_as_is: [22, 27], field_accuracy: [402, 415] } },
  live_tracking: { mode: "on", metrics: { approve_as_is: [102, 118], shadow_match: [91, 96] }, verdicts: { match: 91, partial: 2, miss: 2, false_positive: 1 } },
  collections: { mode: "on", metrics: { approve_as_is: [49, 59] }, critical: 1, lastCriticalDays: 1 },
  purser: { mode: "on", metrics: { approve_as_is: [38, 52] } },
  documentation_desk: { mode: "on", metrics: { shadow_match: [143, 162] }, verdicts: { match: 143, partial: 9, miss: 6, false_positive: 4, no_human_action: 11 }, shadowDays: 24 },
  logistics_desk: { mode: "on", metrics: { shadow_match: [211, 228] }, verdicts: { match: 211, partial: 7, miss: 6, false_positive: 4, no_human_action: 15 }, shadowDays: 31 },
  collections_desk: { mode: "on", metrics: { shadow_match: [57, 70] }, verdicts: { match: 57, partial: 5, miss: 5, false_positive: 3 }, critical: 1, lastCriticalDays: 6, shadowDays: 12 },
  sales_desk: { mode: "shadow", metrics: { shadow_match: [38, 45] }, verdicts: { match: 38, partial: 3, miss: 2, no_human_action: 2 }, shadowDays: 9 },
};

export function jobLabel(job: JobKey): string {
  return job.endsWith("_desk") ? DESK_NAMES[job.slice(0, -5) as keyof typeof DESK_NAMES] : AUTOMATION_NAMES[job as AutomationKey];
}

export function accuracyFixtures(): JobAccuracy[] {
  const jobs: JobKey[] = [...AUTOMATION_KEYS, ...DESK_KEYS.map((d) => `${d}_desk` as const)];
  return jobs.map((job) => {
    const seed = JOB_SEEDS[job];
    const metrics = Object.fromEntries(Object.entries(seed.metrics).map(([k, [s, n]]) => [k, rate(s, n)])) as JobAccuracy["metrics"];
    const headline = metrics.shadow_match ?? metrics.approve_as_is ?? metrics.field_accuracy ?? metrics.precision_blocking;
    return {
      job,
      job_label: jobLabel(job),
      mode: seed.mode,
      metrics,
      verdicts: seed.verdicts ?? {},
      critical_errors: seed.critical ?? 0,
      last_critical_at: seed.lastCriticalDays ? fromNow(-seed.lastCriticalDays * DAY) : null,
      shadow_started_at: seed.shadowDays ? fromNow(-seed.shadowDays * DAY) : null,
      shadow_ends_at: seed.shadowDays ? fromNow((60 - seed.shadowDays) * DAY) : null,
      trend: headline?.value ? trend(Number(headline.value)) : [],
    };
  });
}

/* ------------------------------------------------------------------ disagreement samples */

type SampleSeed = [job: JobKey, hoursAgo: number, ref: string | null, aiWould: string, personDid: string | null, verdict: ShadowVerdict, critical?: boolean, fields?: ShadowSample["field_scores"]];

const SAMPLE_SEEDS: SampleSeed[] = [
  ["logistics_desk", 3, "EXP-0418", "Chase BlueWave Logistics for the VGM (cut-off in 30 h)", "Chased BlueWave Logistics for the VGM 40 minutes later", "match"],
  ["logistics_desk", 6, "EXP-0422", "Ask Hamburg Süd Agency to confirm the reefer plug-in", "Called the terminal instead", "partial"],
  ["logistics_desk", 9, "EXP-0425", "Send ETA slip update to Rhein Chemie Handel GmbH", null, "no_human_action"],
  ["logistics_desk", 14, "IMP-0107", "Remind Saigon Cargo Partners about the delivery order", "Nothing: the delivery order had already arrived by WhatsApp", "false_positive"],
  ["logistics_desk", 20, "EXP-0431", "Wait: SI cut-off is in 4 days", "Sent the shipping instructions to Gulf Line Agencies the same day", "miss"],
  ["documentation_desk", 2, "EXP-0418", "Request BL correction: consignee name differs from the LC", "Requested the same correction from BlueWave Logistics", "match"],
  ["documentation_desk", 5, "EXP-0419", "Request certificate of origin from Nairobi Fresh Produce Ltd", "Requested it, with a different deadline", "partial", false, [
    { field: "deadline", ai: "in 3 days", person: "in 5 days", match: false },
    { field: "recipient", ai: "Nairobi Fresh Produce Ltd", person: "Nairobi Fresh Produce Ltd", match: true },
  ]],
  ["documentation_desk", 11, "EXP-0427", "Finalize the commercial invoice", "Corrected the HS code first, then finalized", "miss", true, [
    { field: "hs_code", ai: "0904.21", person: "0904.22", match: false },
  ]],
  ["documentation_desk", 30, "EXP-0402", "Start the LC presentation checklist (21 days left)", "Started it the next morning", "match"],
  ["collections_desk", 4, "INV-26-0091", "Send payment reminder (rung 1) to Al Noor Foodstuff Trading LLC", "Sent rung 1 reminder", "match"],
  ["collections_desk", 18, "INV-26-0084", "Send payment reminder (rung 2) to Paulista Importadora Ltda", "Called the buyer: a dispute is open about short shipment", "miss", true],
  ["collections_desk", 28, "INV-26-0077", "Wait: payment advice expected Friday", "Recorded the receipt on Thursday", "partial"],
  ["follow_ups", 1, "EXP-0418", "Chase VGM from BlueWave Logistics", "Same reminder, same contact", "match"],
  ["follow_ups", 7, "EXP-0420", "Chase the phytosanitary certificate from Mombasa Agro Inspect", "Chased by phone", "partial"],
  ["follow_ups", 15, "PO-26-0033", "Remind Ho Chi Minh Spice Co. about the cargo-ready date", null, "no_human_action"],
  ["live_tracking", 2, "EXP-0412", "Tell Lakeshore Gourmet Inc. the ETA moved to 14 Dec", "Sent the same update", "match"],
  ["live_tracking", 26, "EXP-0409", "Tell Rhein Chemie Handel GmbH the vessel departed", "Sent the update with a container list", "partial"],
];

export function sampleFixtures(): ShadowSample[] {
  return SAMPLE_SEEDS.map(([job, hoursAgo, ref, aiWould, personDid, verdict, critical, fields], i) => ({
    id: fixtureId(0xb5, i + 1),
    job,
    at: fromNow(-hoursAgo * HOUR - i * 7 * MIN),
    subject_type: ref?.startsWith("INV") ? "invoice" : ref?.startsWith("PO") ? "purchase_order" : ref ? "shipment" : null,
    subject_id: ref ? fixtureId(0xd0, i + 1) : null,
    subject_ref: ref,
    ai_would: aiWould,
    person_did: personDid,
    verdict,
    critical_error: !!critical,
    field_scores: fields ?? [],
    ai_run_id: fixtureId(0xe0, i + 1),
    reviewed: i % 4 === 0 && verdict === "match",
    review_note: null,
  }));
}

export function settingsFixture(): AiWorkspaceSettings {
  return { daily_auto_cap: 100, anomaly_hold: true, digest: "daily", desk_case_budget_usd: "0.50", version: 2, updated_at: fromNow(-14 * DAY) };
}
