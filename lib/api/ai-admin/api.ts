/**
 * AI admin data access: skills and evals through the contract's operations (`callOp`, mocked by
 * `registerAiAdminMocks`), the usage meter and the workspace AI switch.
 */
import { request } from "@/lib/api/core/http";
import { callOp, opMeta } from "@/lib/api/core/ops";
import { apiUrl } from "@/lib/api/core/config";
import { byMode } from "./adapter";
import { mockAiFeatures, setMockWorkspaceAi } from "@/lib/api/me/mock";
import { registerAiAdminMocks, usageMock } from "./mock";
import { requirePermission, setMockExtendedFeature, type ExtendedAiFeature } from "./mock-gates";
import type { SkillCreate, SkillDetail, SkillRead, SkillVersionCreate, SkillVersionRead, UsageMeter, UsageRead, UsageSettingsUpdate } from "./types";

registerAiAdminMocks();

export interface AiAdminApi {
  skills(): Promise<SkillRead[]>;
  skill(skillId: string): Promise<SkillDetail>;
  createSkill(body: SkillCreate, idempotencyKey?: string): Promise<SkillDetail>;
  addVersion(skillId: string, body: SkillVersionCreate, idempotencyKey?: string): Promise<SkillVersionRead>;
  evaluate(skillId: string, versionNo: number): Promise<SkillVersionRead>;
  activate(skillId: string, versionNo: number): Promise<SkillDetail>;
  rollback(skillId: string): Promise<SkillDetail>;
  /** `get_ai_usage` for a month (`2026-11`; default: this month). */
  usage(period?: string): Promise<UsageRead>;
  /** `set_ai_usage_behaviour`: what happens at 100% for one meter. */
  updateUsageSettings(body: UsageSettingsUpdate): Promise<UsageRead>;
  /** `export_ai_usage`: CSV of the month's usage (a link the browser downloads), optionally one meter. */
  usageExportUrl(period: string, meter?: UsageMeter): string;
  /** The workspace-wide AI switch (owners and admins). */
  setWorkspaceAi(enabled: boolean): Promise<unknown>;
  /** Switches for ADR 0210 §13 features not yet in the contract's AIFeature enum. */
  setExtendedFeature(key: ExtendedAiFeature, enabled: boolean): Promise<unknown>;
}

const skillsOps = {
  skills: () => callOp("list_skills"),
  skill: (skill_id: string) => callOp("get_skill", { path: { skill_id } }),
  createSkill: (body: SkillCreate, idempotencyKey?: string) => callOp("create_skill", { body, idempotencyKey }),
  addVersion: (skill_id: string, body: SkillVersionCreate, idempotencyKey?: string) => callOp("add_version", { path: { skill_id }, body, idempotencyKey }),
  evaluate: (skill_id: string, version_no: number) => callOp("evaluate_version", { path: { skill_id, version_no } }),
  activate: (skill_id: string, version_no: number) => callOp("activate_version", { path: { skill_id, version_no } }),
  rollback: (skill_id: string) => callOp("rollback", { path: { skill_id } }),
};

const usageOps = {
  usage: (period?: string) => callOp("get_ai_usage", { query: { period } }),
  updateUsageSettings: ({ meter, behaviour }: UsageSettingsUpdate) => callOp("set_ai_usage_behaviour", { path: { meter }, body: { behaviour } }),
};

export const httpAiAdmin: AiAdminApi = {
  ...skillsOps,
  ...usageOps,
  usageExportUrl: (period, meter) => apiUrl(opMeta("export_ai_usage").path, { period, meter }),
  setWorkspaceAi: (enabled) => callOp("set_ai_feature", { path: { key: "all" }, body: { enabled } }),
  // MOCK: PUT /ai/features/{key} for voice_notes, external_agents, translation (not in the AIFeature enum yet)
  setExtendedFeature: (key, enabled) => request(`/ai/features/${encodeURIComponent(key)}`, { method: "PUT", body: { enabled } }),
};

export const mockAiAdmin: AiAdminApi = {
  ...skillsOps,
  ...usageOps,
  usageExportUrl: (period, meter) => `data:text/csv;charset=utf-8,${encodeURIComponent(usageMock.csv(period, meter))}`,
  setWorkspaceAi: async (enabled) => {
    requirePermission("settings:manage");
    setMockWorkspaceAi(enabled);
    return mockAiFeatures();
  },
  setExtendedFeature: async (key, enabled) => {
    requirePermission("settings:manage");
    setMockExtendedFeature(key, enabled);
    return { key, enabled };
  },
};

/** The adapter for the current mode (chosen per call, so tests can switch modes). */
export const aiAdminApi: AiAdminApi = byMode({ http: httpAiAdmin, mock: mockAiAdmin });
