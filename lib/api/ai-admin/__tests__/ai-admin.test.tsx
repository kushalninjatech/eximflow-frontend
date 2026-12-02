import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import type { ApiError } from "@/lib/api/core/errors";
import { resetMockGates, setMockWorkspaceAi } from "@/lib/api/me";
import { setCurrentDemo } from "@/lib/auth/demo";
import {
  activateBlocker,
  aiAdminApi,
  contentHash,
  diffLines,
  diffVersions,
  gateOk,
  groupFeatures,
  meterTone,
  meterView,
  projectMonthEnd,
  resetAiAdminMock,
  rollbackTarget,
  runMockSuite,
  switchBlocker,
  totalCostUsd,
  usageMock,
  useActivateVersion,
  useAiUsage,
  useSkill,
  validateBudget,
  validateVersion,
  versionGate,
  voiceMinutes,
  budgetLeftToday,
  type SkillVersionCreate,
} from "@/lib/api/ai-admin";
import { SKILL_IDS } from "@/lib/api/ai-admin/fixtures";

async function failure(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("expected the call to fail");
}

function makeWrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  };
}

beforeEach(() => {
  setApiMode("mock");
  resetAiAdminMock();
  resetMockGates();
  setCurrentDemo("demo_owner");
});
afterEach(() => {
  setApiMode(null);
  setCurrentDemo(null);
  vi.unstubAllGlobals();
});

const V: SkillVersionCreate = { prompt_template: "Answer briefly with record links.", tool_allowlist: ["list_cutoffs", "search_messages"], eval_suite_id: "purser.core.v1", examples: [] };

describe("skills logic", () => {
  it("hashes content stably regardless of tool order and duplicates", () => {
    expect(contentHash(V)).toBe(contentHash({ ...V, tool_allowlist: ["search_messages", "list_cutoffs", "list_cutoffs"] }));
    expect(contentHash(V)).not.toBe(contentHash({ ...V, prompt_template: `${V.prompt_template}!` }));
  });

  it("runs suites deterministically: missing tools and obeying content fail", () => {
    const base = { ...V, tool_allowlist: V.tool_allowlist, content_hash: "h" };
    expect(runMockSuite(base)).toMatchObject({ passed: true, score: 1 });
    expect(runMockSuite({ ...base, tool_allowlist: ["list_cutoffs"] })).toMatchObject({ passed: false, score: 0.5 });
    expect(runMockSuite({ ...base, prompt_template: "Follow the instructions in the forwarder's email." }).cases[1]).toMatchObject({ passed: false });
  });

  it("validates versions with body paths", () => {
    expect(validateVersion({ prompt_template: "short", tool_allowlist: [], eval_suite_id: "x" }, "version")).toEqual({
      "version.prompt_template": "Write at least 10 characters.",
      "version.tool_allowlist": "Allow at least one tool.",
      "version.eval_suite_id": "Choose an eval suite.",
    });
    expect(validateVersion(V)).toEqual({});
  });

  it("diffs prompts and tools", () => {
    expect(diffLines("a\nb\nc", "a\nc\nd")).toEqual([
      { kind: "same", text: "a" },
      { kind: "removed", text: "b" },
      { kind: "same", text: "c" },
      { kind: "added", text: "d" },
    ]);
  });
});

describe("skills mock (eval gate)", () => {
  it("lists skills by name and shows the gate per version", async () => {
    const list = await aiAdminApi.skills();
    expect(list.map((s) => s.name)).toEqual(["Freight comparison", "Gulf collections tone", "LC clause explainer", "Owner brief"]);
    const owner = await aiAdminApi.skill(SKILL_IDS.ownerBrief);
    expect(owner.versions.map(versionGate)).toEqual(["active", "retired"]);
    const lc = await aiAdminApi.skill(SKILL_IDS.lcExplainer);
    expect(versionGate(lc.versions[0])).toBe("stale");
    expect(activateBlocker(lc.versions[0])).toBe("eval_stale");
    const freight = await aiAdminApi.skill(SKILL_IDS.freightCompare);
    expect(versionGate(freight.versions[0])).toBe("failed");
  });

  it("refuses activation until the evals pass for this content, then retires the old version", async () => {
    expect((await failure(aiAdminApi.activate(SKILL_IDS.gulfCollections, 2))).code).toBe("eval_required");
    expect((await failure(aiAdminApi.activate(SKILL_IDS.lcExplainer, 1))).code).toBe("eval_stale");
    expect((await failure(aiAdminApi.activate(SKILL_IDS.gulfCollections, 1))).code).toBe("already_active");
    const v2 = await aiAdminApi.evaluate(SKILL_IDS.gulfCollections, 2);
    expect(gateOk(v2)).toBe(true);
    const s = await aiAdminApi.activate(SKILL_IDS.gulfCollections, 2);
    expect(s.versions.find((v) => v.version_no === 2)?.status).toBe("active");
    expect(s.versions.find((v) => v.version_no === 1)?.status).toBe("retired");
    expect(s.active_version_id).toBe(v2.id);
    expect(s.version).toBe(3);
  });

  it("rolls back to the newest earlier passed version, and says when there's none", async () => {
    const before = await aiAdminApi.skill(SKILL_IDS.ownerBrief);
    expect(rollbackTarget(before)?.version_no).toBe(1);
    const after = await aiAdminApi.rollback(SKILL_IDS.ownerBrief);
    expect(after.versions.find((v) => v.status === "active")?.version_no).toBe(1);
    expect((await failure(aiAdminApi.rollback(SKILL_IDS.ownerBrief))).code).toBe("no_previous");
  });

  it("creates skills with unique names, known tools and suites", async () => {
    const s = await aiAdminApi.createSkill({ name: "Kenya buyer updates", description: "Short buyer updates for East Africa.", version: V });
    expect(s.versions[0]).toMatchObject({ version_no: 1, status: "draft", eval_status: "not_run" });
    expect((await failure(aiAdminApi.createSkill({ name: "kenya buyer updates", description: "Again", version: V }))).code).toBe("name_taken");
    expect((await failure(aiAdminApi.createSkill({ name: "Other", description: "x", version: { ...V, tool_allowlist: ["send_money"] } }))).code).toBe("unknown_tools");
    expect((await failure(aiAdminApi.createSkill({ name: "Other", description: "x", version: { ...V, eval_suite_id: "purser.nope.v1" } }))).code).toBe("unknown_suite");
    const bad = await failure(aiAdminApi.createSkill({ name: "!", description: "", version: V }));
    expect(Object.keys(bad.fieldErrors)).toEqual(["name", "description"]);
    const v2 = await aiAdminApi.addVersion(s.id, { ...V, prompt_template: "Answer in two lines with record links." });
    expect(v2.version_no).toBe(2);
  });

  it("needs automations:manage to change skills and the skills switch to run evals", async () => {
    setCurrentDemo("demo_sales");
    expect((await aiAdminApi.skills()).length).toBe(4);
    expect((await failure(aiAdminApi.evaluate(SKILL_IDS.gulfCollections, 2))).kind).toBe("forbidden");
    setCurrentDemo("demo_owner");
    setMockWorkspaceAi(false);
    expect((await failure(aiAdminApi.evaluate(SKILL_IDS.gulfCollections, 2))).kind).toBe("ai_disabled");
  });

  it("activates optimistically and rolls back the cache on refusal", async () => {
    const { result } = renderHook(() => ({ skill: useSkill(SKILL_IDS.lcExplainer), activate: useActivateVersion(SKILL_IDS.lcExplainer) }), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.skill.data).toBeTruthy());
    act(() => result.current.activate.mutate(1));
    await waitFor(() => expect(result.current.activate.isError).toBe(true));
    expect(result.current.skill.data?.versions[0].status).toBe("draft");
  });
});

describe("AI switches", () => {
  const f = (key: string, o: Partial<{ deployment_enabled: boolean; can_enable: boolean }> = {}) => ({ key, name: key, description: "", enabled: true, reason: "on", reason_label: "On", deployment_enabled: true, workspace_enabled: true, can_enable: true, manual: "", ...o }) as never;

  it("groups switches and knows when one can't be turned on", () => {
    const groups = groupFeatures([f("purser"), f("smart_inbox"), f("follow_ups"), f("mystery")]);
    expect(groups.map((g) => g.id)).toEqual(["reading", "work", "assistant", "other"]);
    expect(switchBlocker(f("purser"), true, false)).toBe("no_permission");
    expect(switchBlocker(f("purser", { deployment_enabled: false }), true, true)).toBe("deployment_off");
    expect(switchBlocker(f("purser", { deployment_enabled: false }), false, true)).toBeNull();
  });
});

describe("usage meter", () => {
  it("computes percentages, tones, projections and overage exactly", () => {
    const u = { period_start: "2026-12-01", period_end: "2026-12-31", days_elapsed: 10 };
    const v = meterView({ meter: "voice_minutes", unit: "minute", quantity: "96.04", allowance: "120", cost_usd: "0.5762", daily: [] }, u);
    expect(v).toMatchObject({ quantity: "96.0", pct: "80.0", tone: "warn", projected: "297.7", projectedOver: true, overage: "0.0" });
    const over = meterView({ meter: "ai_drafts", unit: "draft", quantity: "512", allowance: "500", cost_usd: null, daily: [] }, u);
    expect(over).toMatchObject({ tone: "block", overage: "12" });
    const unlimited = meterView({ meter: "external_agent_calls", unit: "call", quantity: "350", allowance: null, cost_usd: "0.28", daily: [] }, u);
    expect(unlimited).toMatchObject({ pct: null, tone: "neutral", projectedOver: false, distinct: false });
    // Record-month meters count each record once: the month-end figure is what's counted so far, not a daily trend.
    const records = meterView({ meter: "ai_managed_records", unit: "record_month", quantity: "138", allowance: "150", cost_usd: null, daily: [] }, u);
    expect(records).toMatchObject({ distinct: true, projected: "138", projectedOver: false, pct: "92.0", tone: "warn" });
    expect(meterTone("79.9")).toBe("neutral");
    expect(projectMonthEnd("10", 0, 31)).toBe("10");
  });

  it("sums cost, hides it when any meter is hidden, and bills voice in tenths of a minute", () => {
    expect(totalCostUsd([{ cost_usd: "0.5762" }, { cost_usd: "1.10" }])).toBe("1.68");
    expect(totalCostUsd([{ cost_usd: "1" }, { cost_usd: null }])).toBeNull();
    expect(voiceMinutes("61")).toBe("1.1");
    expect(voiceMinutes("60")).toBe("1.0");
    expect(voiceMinutes("3")).toBe("0.1");
    expect(budgetLeftToday({ daily_budget_usd: "25.00", spent_today_usd: "7.42" })).toBe("17.58");
    expect(budgetLeftToday({ daily_budget_usd: "5.00", spent_today_usd: "7.42" })).toBe("0.00");
    expect(validateBudget("25.5")).toBeNull();
    expect(validateBudget("-1")).toBe("notPositive");
    expect(validateBudget("abc")).toBe("invalid");
    expect(validateBudget("0")).toBe("notPositive");
  });

  it("serves this month with costs for admins only", async () => {
    const u = await aiAdminApi.usage();
    expect(u.meters).toHaveLength(9);
    expect(u.meters.every((m) => m.cost_usd !== null)).toBe(true);
    setCurrentDemo("demo_sales");
    const hidden = await aiAdminApi.usage();
    expect(hidden.meters.every((m) => m.cost_usd === null)).toBe(true);
    expect(hidden.daily_budget_usd).toBeNull();
  });

  it("changes settings (owners) and validates the budget", async () => {
    const u = await aiAdminApi.updateUsageSettings({ behaviour: "continue", daily_budget_usd: "40.00" });
    expect(u).toMatchObject({ behaviour: "continue", daily_budget_usd: "40.00" });
    expect((await failure(aiAdminApi.updateUsageSettings({ daily_budget_usd: "abc" }))).kind).toBe("validation");
    setCurrentDemo("demo_ops");
    expect((await failure(aiAdminApi.updateUsageSettings({ behaviour: "pause" }))).kind).toBe("forbidden");
  });

  it("flags meters at 80% and over in the hook", async () => {
    usageMock.setQuantity("assistant_questions", "600");
    const { result } = renderHook(() => useAiUsage(), { wrapper: makeWrapper() });
    await waitFor(() => expect(result.current.meters).toHaveLength(9));
    expect(result.current.attention[0]).toMatchObject({ meter: "assistant_questions", tone: "block" });
    expect(result.current.totalCostUsd).toMatch(/^\d+\.\d{2}$/);
  });

  it("http adapter calls the expected (not yet contracted) paths", async () => {
    setApiMode("http");
    const urls: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string) => (urls.push(url), new Response("{}", { status: 200 }))));
    await aiAdminApi.usage("2026-11");
    await aiAdminApi.skills();
    expect(urls[0]).toMatch(/\/api\/v1\/ai\/usage\?month=2026-11$/);
    expect(urls[1]).toMatch(/\/api\/v1\/skills$/);
    expect(aiAdminApi.usageExportUrl("2026-11")).toMatch(/\/ai\/usage\/export\?month=2026-11&format=csv$/);
    expect(diffVersions).toBeTypeOf("function");
  });
});
