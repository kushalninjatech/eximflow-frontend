/**
 * Mock adapter for skills (contract operations, via `defineMockOp`) and the usage meter (not in the contract).
 * Business rules mirror backend skill_service (ADR 0062): unique names, known tools and suites, eval gate on
 * activate (passed + same content hash), activation retires the previous version, rollback to the newest earlier
 * version that passed.
 */
import { defineMockOp } from "@/lib/api/core/ops";
import { mockNotFound, mockResponse } from "@/lib/api/core/mock";
import { emitMockStreamEvent } from "@/lib/api/stream/mock";
import * as D from "./decimal";
import { skillsFixture, usageFixture } from "./fixtures";
import { newUuid } from "./ids";
import { activateBlocker, contentHash, isKnownSuite, rollbackTarget, runMockSuite, unknownTools, validateVersion, SKILL_NAME } from "./logic";
import { badRequest, conflict, mockHas, requireAi, requirePermission, validationError } from "./mock-gates";
import type { SkillDetail, SkillRead, SkillVersionCreate, SkillVersionRead, UsageRead, UsageSettingsUpdate } from "./types";

let skills: SkillDetail[] = skillsFixture();
let usage: UsageRead = usageFixture();

export function resetAiAdminMock(): void {
  skills = skillsFixture();
  usage = usageFixture();
}

/** Read access for other mocks (Purser checks a conversation's skill is active). */
export function mockSkills(): SkillDetail[] {
  return structuredClone(skills);
}

export function mockSkillByName(name: string): SkillDetail | undefined {
  return structuredClone(skills.find((s) => s.name.toLowerCase() === name.trim().toLowerCase()));
}

const summary = (s: SkillDetail): SkillRead => {
  const { versions: _v, ...rest } = s;
  void _v;
  return rest;
};

function find(id: string): SkillDetail {
  return skills.find((s) => s.id === id) ?? mockNotFound("Skill");
}

function findVersion(s: SkillDetail, no: number): SkillVersionRead {
  return s.versions.find((x) => x.version_no === Number(no)) ?? mockNotFound("Skill version");
}

function checkVersion(data: SkillVersionCreate, prefix = ""): void {
  const errs = validateVersion(data, prefix);
  if (Object.keys(errs).length) throw validationError(errs);
  const unknown = unknownTools(data.tool_allowlist);
  if (unknown.length) throw badRequest("unknown_tools", `These aren't Purser tools: ${unknown.join(", ")}.`, { field: "tool_allowlist" });
  if (!isKnownSuite(data.eval_suite_id)) throw badRequest("unknown_suite", `Unknown eval suite: ${data.eval_suite_id}.`, { field: "eval_suite_id" });
}

function newVersion(skillId: string, no: number, data: SkillVersionCreate): SkillVersionRead {
  return {
    id: newUuid(),
    skill_id: skillId,
    version_no: no,
    prompt_template: data.prompt_template,
    tool_allowlist: [...new Set(data.tool_allowlist)].sort(),
    examples: (data.examples ?? []).map((e) => ({ question: e.question, answer: e.answer })),
    eval_suite_id: data.eval_suite_id,
    content_hash: contentHash(data),
    status: "draft",
    eval_status: "not_run",
    eval_result: null,
    evaluated_at: null,
    activated_at: null,
    created_at: new Date().toISOString(),
  };
}

function save(next: SkillDetail): SkillDetail {
  skills = skills.map((s) => (s.id === next.id ? next : s));
  emitMockStreamEvent({ type: "skill.updated", subject_type: "skill", subject_id: next.id });
  return next;
}

function switchTo(s: SkillDetail, target: SkillVersionRead): SkillDetail {
  const now = new Date().toISOString();
  const versions = s.versions.map((v) =>
    v.id === target.id ? { ...v, status: "active" as const, activated_at: now } : v.status === "active" ? { ...v, status: "retired" as const } : v,
  );
  return save({ ...s, versions, active_version_id: target.id, version: s.version + 1, updated_at: now });
}

let registered = false;

export function registerAiAdminMocks(): void {
  if (registered) return;
  registered = true;

  defineMockOp("list_skills", () => {
    requirePermission("trade:read");
    return mockResponse([...skills].sort((a, b) => a.name.localeCompare(b.name)).map(summary));
  });

  defineMockOp("get_skill", ({ path }) => {
    requirePermission("trade:read");
    const s = find(path!.skill_id);
    return mockResponse({ ...s, versions: [...s.versions].sort((a, b) => b.version_no - a.version_no) });
  });

  defineMockOp("create_skill", ({ body }) => {
    requirePermission("automations:manage");
    const b = body!;
    const errs: Record<string, string> = {};
    if (!SKILL_NAME.test(b.name ?? "")) errs.name = "Use 2–80 letters, numbers, spaces, dots, dashes or underscores, starting with a letter or number.";
    if (!b.description?.trim()) errs.description = "Describe what the skill is for.";
    else if (b.description.length > 2000) errs.description = "Keep it under 2,000 characters.";
    if (Object.keys(errs).length) throw validationError({ ...errs, ...validateVersion(b.version, "version") });
    checkVersion(b.version, "version");
    if (skills.some((s) => s.name.toLowerCase() === b.name.trim().toLowerCase())) throw conflict("name_taken", "A skill with that name already exists.", { field: "name" });
    const id = newUuid();
    const now = new Date().toISOString();
    const skill: SkillDetail = { id, name: b.name.trim(), description: b.description.trim(), active_version_id: null, version: 1, created_at: now, updated_at: now, versions: [newVersion(id, 1, b.version)] };
    skills = [skill, ...skills];
    emitMockStreamEvent({ type: "skill.created", subject_type: "skill", subject_id: id });
    return mockResponse(skill);
  });

  defineMockOp("add_version", ({ path, body }) => {
    requirePermission("automations:manage");
    const s = find(path!.skill_id);
    checkVersion(body!);
    const no = Math.max(0, ...s.versions.map((v) => v.version_no)) + 1;
    const v = newVersion(s.id, no, body!);
    save({ ...s, versions: [v, ...s.versions], updated_at: v.created_at });
    return mockResponse(v);
  });

  defineMockOp("evaluate_version", ({ path }) => {
    requirePermission("automations:manage");
    requireAi("skills");
    const s = find(path!.skill_id);
    const v = findVersion(s, path!.version_no);
    const result = runMockSuite(v);
    const next: SkillVersionRead = { ...v, eval_status: result.passed ? "passed" : "failed", eval_result: { ...result }, evaluated_at: new Date().toISOString() };
    save({ ...s, versions: s.versions.map((x) => (x.id === v.id ? next : x)) });
    return mockResponse(next);
  });

  defineMockOp("activate_version", ({ path }) => {
    requirePermission("automations:manage");
    const s = find(path!.skill_id);
    const v = findVersion(s, path!.version_no);
    const blocker = activateBlocker(v);
    if (blocker === "already_active") throw conflict(blocker, "This version is already active.");
    if (blocker === "eval_required") throw conflict(blocker, "This version hasn't passed its eval suite. Run the evals first.");
    if (blocker === "eval_stale") throw conflict(blocker, "This version changed after its evals ran. Run them again.");
    return mockResponse(switchTo(s, v));
  });

  defineMockOp("rollback", ({ path }) => {
    requirePermission("automations:manage");
    const s = find(path!.skill_id);
    const target = rollbackTarget(s);
    if (!target) throw conflict("no_previous", "There's no earlier version that passed its evals to roll back to.");
    return mockResponse(switchTo(s, target));
  });
}

/* ---------------------------------------------------------------- usage (not in the contract) */

function withCostVisibility(u: UsageRead): UsageRead {
  // Internal model cost is for owners and admins who manage AI; everyone else sees quantities only.
  if (mockHas("automations:manage")) return u;
  return { ...u, daily_budget_usd: null, spent_today_usd: null, meters: u.meters.map((m) => ({ ...m, cost_usd: null })) };
}

export const usageMock = {
  async get(month?: string): Promise<UsageRead> {
    requirePermission("tenant:read");
    if (month && month !== usage.month) {
      // Earlier months: the same shape, fully elapsed and a little lower.
      const [y, m] = month.split("-").map(Number);
      const end = new Date(Date.UTC(y, m, 0));
      const past = usageFixture(end);
      return mockResponse(withCostVisibility({ ...past, days_elapsed: end.getUTCDate(), spent_today_usd: null }));
    }
    return mockResponse(withCostVisibility(usage));
  },
  async updateSettings(body: UsageSettingsUpdate): Promise<UsageRead> {
    requirePermission("tenant:manage");
    if (body.daily_budget_usd !== undefined && body.daily_budget_usd !== null && !/^\d+(\.\d{1,2})?$/.test(body.daily_budget_usd)) {
      throw validationError({ daily_budget_usd: "Enter an amount in USD, like 25 or 25.50." });
    }
    if (body.daily_budget_usd !== undefined && body.daily_budget_usd !== null && D.compare(body.daily_budget_usd, "0") <= 0) {
      throw validationError({ daily_budget_usd: "The budget must be more than zero." });
    }
    usage = { ...usage, behaviour: body.behaviour ?? usage.behaviour, daily_budget_usd: body.daily_budget_usd === undefined ? usage.daily_budget_usd : body.daily_budget_usd };
    emitMockStreamEvent({ type: "ai_usage.settings_updated", subject_type: null, subject_id: null });
    return mockResponse(withCostVisibility(usage));
  },
  /** Test helper: set a meter's quantity (to drive 80% / 100% states). */
  setQuantity(meter: UsageRead["meters"][number]["meter"], quantity: string): void {
    usage = { ...usage, meters: usage.meters.map((m) => (m.meter === meter ? { ...m, quantity } : m)) };
  },
};
