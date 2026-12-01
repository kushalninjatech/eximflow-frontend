import { beforeEach, describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/core/errors";
import { applyPolicy, automationsApi, effectiveLevel, resetAutomationsMock } from "@/lib/api/automations/legacy";
import { overviewFixture } from "@/lib/api/automations/legacy/fixtures";

const byKey = (key: string) => overviewFixture().automations.find((a) => a.key === key)!;

describe("applyPolicy", () => {
  it("changes the automation's own level", () => {
    const next = applyPolicy(byKey("follow_ups"), { level: "act_then_tell" });
    expect(next.level).toBe("act_then_tell");
  });

  it("does not mutate its input", () => {
    const a = byKey("follow_ups");
    applyPolicy(a, { level: "act_then_tell" });
    expect(a.level).toBe("always_ask");
  });

  it("sets and clears a per-action override", () => {
    const a = byKey("smart_inbox");
    const set = applyPolicy(a, { action_type: "flag_fraud", level: "always_ask" });
    expect(set.rules.find((r) => r.action_type === "flag_fraud")?.level).toBe("always_ask");
    const cleared = applyPolicy(set, { action_type: "flag_fraud", level: null });
    const rule = cleared.rules.find((r) => r.action_type === "flag_fraud")!;
    expect(rule.level).toBeNull();
    expect(effectiveLevel(rule, cleared)).toBe("act_then_tell");
  });

  it("refuses to make a never-automatic action automatic", () => {
    const a = byKey("follow_ups");
    expect(() => applyPolicy(a, { action_type: "first_contact", level: "act_then_tell" })).toThrow(ApiError);
    expect(() => applyPolicy(a, { action_type: "first_contact", level: "ask_if_unsure" })).toThrow(/never automatic/);
  });

  it("keeps never-automatic actions at Always ask whatever the automation level", () => {
    const a = applyPolicy(byKey("collections"), { level: "act_then_tell" });
    for (const r of a.rules.filter((x) => x.never_automatic)) expect(effectiveLevel(r, a)).toBe("always_ask");
    // clearing an override on a locked rule leaves it locked
    const b = applyPolicy(a, { action_type: "release_payment", level: null });
    expect(b.rules.find((r) => r.action_type === "release_payment")?.level).toBe("always_ask");
  });

  it("accepting an earned-autonomy suggestion raises only that action and clears the suggestion", () => {
    const a = byKey("follow_ups");
    const s = a.suggestion!;
    const next = applyPolicy(a, { action_type: s.action_type, level: s.to_level });
    expect(next.suggestion).toBeNull();
    expect(next.level).toBe("always_ask");
    expect(effectiveLevel(next.rules.find((r) => r.action_type === s.action_type)!, next)).toBe("ask_if_unsure");
  });

  it("dismissing a suggestion keeps the level", () => {
    const a = byKey("follow_ups");
    const next = applyPolicy(a, { action_type: a.suggestion!.action_type, dismiss_suggestion: true });
    expect(next.suggestion).toBeNull();
    expect(next.rules.find((r) => r.action_type === "routine_reminder")?.level).toBeNull();
  });

  it("pauses and resumes without losing the status", () => {
    const paused = applyPolicy(byKey("smart_inbox"), { paused: true });
    expect(paused.paused).toBe(true);
    const resumed = applyPolicy(paused, { paused: false });
    expect(resumed.paused).toBe(false);
    expect(resumed.status).toBe("running");
  });

  it("404s on an unknown action type", () => {
    expect(() => applyPolicy(byKey("smart_inbox"), { action_type: "nope", level: "always_ask" })).toThrow(/not found/);
  });
});

describe("mock adapter", () => {
  beforeEach(() => resetAutomationsMock());

  it("persists a policy change across reads", async () => {
    await automationsApi.setPolicy("live_tracking", { level: "always_ask" });
    const o = await automationsApi.overview();
    expect(o.automations.find((a) => a.key === "live_tracking")?.level).toBe("always_ask");
  });

  it("rejects locked changes and leaves state untouched", async () => {
    await expect(automationsApi.setPolicy("collections", { action_type: "release_payment", level: "act_then_tell" })).rejects.toMatchObject({ status: 422 });
    const o = await automationsApi.overview();
    expect(o.automations.find((a) => a.key === "collections")?.rules.find((r) => r.action_type === "release_payment")?.level).toBe("always_ask");
  });

  it("confirms and rejects learned facts", async () => {
    await automationsApi.decideLearned("mem_busan_notify", "confirm");
    await automationsApi.decideLearned("mem_rhein_pdf", "reject");
    const o = await automationsApi.overview();
    expect(o.learned.map((m) => m.status)).toEqual(["confirmed", "proposed", "rejected"]);
  });

  it("lists every never-automatic class from the brief", async () => {
    const o = await automationsApi.overview();
    expect(o.never_automatic.map((n) => n.key)).toEqual(["move_money", "bank_details", "first_contact", "gov_filing", "lc_amendment", "buyer_commitment", "delete_data"]);
    for (const a of o.automations) for (const r of a.rules.filter((x) => x.never_automatic)) expect(r.level).toBe("always_ask");
  });
});
