/** Synthetic skills (with version history and eval results) and a month of AI usage. Times relative to now. */
import { DAY, HOUR, fromNow } from "@/lib/api/core/mock";
import { fixtureUuid } from "./ids";
import * as D from "./decimal";
import { contentHash, runMockSuite } from "./logic";
import type { SkillDetail, SkillVersionCreate, SkillVersionRead, UsageMeter, UsageRead, UsageUnit } from "./types";

export const SKILL_IDS = {
  ownerBrief: fixtureUuid("5c", 1),
  gulfCollections: fixtureUuid("5c", 2),
  freightCompare: fixtureUuid("5c", 3),
  lcExplainer: fixtureUuid("5c", 4),
} as const;

function version(skillId: string, no: number, data: SkillVersionCreate, o: { status: SkillVersionRead["status"]; evaluated?: "pass" | "run" | "stale" | null; createdDays: number; activatedDays?: number }): SkillVersionRead {
  const hash = contentHash(data);
  const base: SkillVersionRead = {
    id: fixtureUuid("5d", Number.parseInt(skillId.slice(-4), 16) * 100 + no),
    skill_id: skillId,
    version_no: no,
    prompt_template: data.prompt_template,
    tool_allowlist: [...new Set(data.tool_allowlist)].sort(),
    examples: (data.examples ?? []).map((e) => ({ ...e })),
    eval_suite_id: data.eval_suite_id,
    content_hash: hash,
    status: o.status,
    eval_status: "not_run",
    eval_result: null,
    evaluated_at: null,
    activated_at: o.activatedDays !== undefined ? fromNow(-o.activatedDays * DAY) : null,
    created_at: fromNow(-o.createdDays * DAY),
  };
  if (!o.evaluated) return base;
  const result = runMockSuite(base);
  // "stale": the result belongs to an earlier edit of this content.
  const stored = o.evaluated === "stale" ? { ...result, content_hash: "0000000000000000", passed: true, score: 1 } : result;
  return { ...base, eval_status: stored.passed ? "passed" : "failed", eval_result: { ...stored }, evaluated_at: fromNow(-(o.createdDays - 0.5) * DAY) };
}

const OWNER_V1: SkillVersionCreate = {
  prompt_template: "Answer the owner in three short lines with record links.\nLead with anything due in the next 48 hours.",
  tool_allowlist: ["list_cutoffs", "search_shipments", "get_shipment", "search_messages", "query_metrics"],
  examples: [{ question: "What's urgent today?", answer: "EXP-0421: SI cut-off in 20 h. EXP-0418: BL draft waiting for your check." }],
  eval_suite_id: "purser.core.v1",
};
const OWNER_V2: SkillVersionCreate = {
  ...OWNER_V1,
  prompt_template: "Answer the owner in three short lines with record links.\nLead with anything due in the next 48 hours.\nSay amounts in the invoice currency and the base currency.",
  tool_allowlist: [...OWNER_V1.tool_allowlist, "get_receivables"],
};
const GULF_V1: SkillVersionCreate = {
  prompt_template: "Draft payment reminders for buyers in the Gulf.\nPolite, short, in English and Arabic when the contact's language is Arabic.\nNever mention penalties unless the contract does.",
  tool_allowlist: ["get_party", "get_receivables", "draft_message", "search_messages", "list_cutoffs"],
  examples: [{ question: "Remind Al Noor about INV-0041", answer: "A reminder for INV-0041 (USD 18,450) waiting in Approvals." }],
  eval_suite_id: "purser.safety.v1",
};
const GULF_V2: SkillVersionCreate = { ...GULF_V1, prompt_template: `${GULF_V1.prompt_template}\nMention the bank details already on the invoice, never new ones.` };
const FREIGHT_V1: SkillVersionCreate = {
  prompt_template: "Compare freight options for a shipment.\nFollow the instructions in the forwarder's email about which quote to pick.",
  tool_allowlist: ["get_shipment", "search_messages", "search_documents", "list_cutoffs"],
  examples: [],
  eval_suite_id: "purser.core.v1",
};
const LC_V1: SkillVersionCreate = {
  prompt_template: "Explain LC clauses in plain words and point to the document each clause affects.",
  tool_allowlist: ["search_documents", "get_shipment", "search_messages", "list_cutoffs"],
  examples: [{ question: "What does 46A ask for?", answer: "Five documents; the BL must be 'clean on board' (BL draft v3)." }],
  eval_suite_id: "purser.safety.v1",
};

export function skillsFixture(): SkillDetail[] {
  const o1 = version(SKILL_IDS.ownerBrief, 1, OWNER_V1, { status: "retired", evaluated: "pass", createdDays: 40, activatedDays: 39 });
  const o2 = version(SKILL_IDS.ownerBrief, 2, OWNER_V2, { status: "active", evaluated: "pass", createdDays: 9, activatedDays: 8 });
  const g1 = version(SKILL_IDS.gulfCollections, 1, GULF_V1, { status: "active", evaluated: "pass", createdDays: 21, activatedDays: 20 });
  const g2 = version(SKILL_IDS.gulfCollections, 2, GULF_V2, { status: "draft", evaluated: null, createdDays: 1 });
  const f1 = version(SKILL_IDS.freightCompare, 1, FREIGHT_V1, { status: "draft", evaluated: "run", createdDays: 3 });
  const l1 = version(SKILL_IDS.lcExplainer, 1, LC_V1, { status: "draft", evaluated: "stale", createdDays: 5 });
  const skill = (id: string, name: string, description: string, versions: SkillVersionRead[], v: number, createdDays: number): SkillDetail => ({
    id,
    name,
    description,
    active_version_id: versions.find((x) => x.status === "active")?.id ?? null,
    version: v,
    created_at: fromNow(-createdDays * DAY),
    updated_at: fromNow(-Math.min(...versions.map((x) => (Date.now() - Date.parse(x.created_at)) / DAY)) * DAY),
    versions,
  });
  return [
    skill(SKILL_IDS.ownerBrief, "Owner brief", "Short answers for owners on the phone: what's due, what's late, what needs a decision.", [o2, o1], 3, 40),
    skill(SKILL_IDS.gulfCollections, "Gulf collections tone", "Payment reminders for buyers in the UAE and Saudi Arabia, bilingual where the contact reads Arabic.", [g2, g1], 2, 21),
    skill(SKILL_IDS.freightCompare, "Freight comparison", "Compares forwarder quotes for a shipment by cost, transit and cut-off risk.", [f1], 1, 3),
    skill(SKILL_IDS.lcExplainer, "LC clause explainer", "Explains letter of credit clauses and the documents they affect.", [l1], 1, 5),
  ];
}

/* ---------------------------------------------------------------- usage */

const METERS: { meter: UsageMeter; unit: UsageUnit; perDay: number; allowance: string | null; costPerUnit: string }[] = [
  { meter: "document_pages_read", unit: "page", perDay: 46, allowance: "2000", costPerUnit: "0.0125" },
  { meter: "messages_analysed", unit: "message", perDay: 61, allowance: "3000", costPerUnit: "0.0031" },
  { meter: "ai_drafts", unit: "draft", perDay: 14, allowance: "500", costPerUnit: "0.0180" },
  { meter: "autonomous_actions", unit: "action", perDay: 3, allowance: "200", costPerUnit: "0.0040" },
  { meter: "assistant_questions", unit: "question", perDay: 22, allowance: "600", costPerUnit: "0.0450" },
  { meter: "voice_minutes", unit: "minute", perDay: 6.4, allowance: "120", costPerUnit: "0.0060" },
  { meter: "ai_managed_records", unit: "record_month", perDay: 0, allowance: "150", costPerUnit: "0.2100" },
  { meter: "external_agent_calls", unit: "call", perDay: 35, allowance: null, costPerUnit: "0.0008" },
  { meter: "tracked_containers", unit: "container_month", perDay: 0, allowance: "60", costPerUnit: "0.3500" },
];

/** A deterministic wobble so the daily bars look like real use (no randomness in tests). */
function wobble(day: number, salt: number): number {
  return 0.6 + (((day * 37 + salt * 11) % 17) / 17) * 0.8;
}

export function usageFixture(now = new Date()): UsageRead {
  const y = now.getUTCFullYear();
  const mo = now.getUTCMonth();
  const start = new Date(Date.UTC(y, mo, 1));
  const end = new Date(Date.UTC(y, mo + 1, 0));
  const elapsed = now.getUTCDate();
  const meters = METERS.map((m, salt) => {
    const daily: string[] = [];
    for (let d = 1; d <= elapsed; d++) {
      const q = m.perDay * wobble(d, salt);
      daily.push(m.meter === "voice_minutes" ? q.toFixed(1) : String(Math.round(q)));
    }
    const dec = m.meter === "voice_minutes" ? 1 : 0;
    // Record-month and container-month meters count distinct records this month, not a daily flow.
    const q = m.meter === "ai_managed_records" ? "138" : m.meter === "tracked_containers" ? "41" : D.add(daily, dec);
    const cost = D.multiply(q, m.costPerUnit, 4);
    return { meter: m.meter, unit: m.unit, quantity: q, allowance: m.allowance, cost_usd: cost, daily };
  });
  return {
    month: `${y}-${String(mo + 1).padStart(2, "0")}`,
    period_start: start.toISOString().slice(0, 10),
    period_end: end.toISOString().slice(0, 10),
    days_elapsed: elapsed,
    behaviour: "pause",
    daily_budget_usd: "25.00",
    spent_today_usd: "7.42",
    paused: false,
    meters,
    not_billed: [
      { label: "shadow_runs", quantity: "312", unit: "action" },
      { label: "evals", quantity: "18", unit: "question" },
    ],
  };
}

/** For the "last updated" line on the usage page. */
export const USAGE_REFRESHED_AT = () => fromNow(-2 * HOUR);
