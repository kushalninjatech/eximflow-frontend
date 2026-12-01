/**
 * AI admin data access: skills and evals through the contract's operations (`callOp`, mocked by
 * `registerAiAdminMocks`), and the usage meter, which isn't in openapi.json yet.
 */
import { request } from "@/lib/api/core/http";
import { callOp } from "@/lib/api/core/ops";
import { apiUrl } from "@/lib/api/core/config";
import { byMode } from "./adapter";
import { registerAiAdminMocks, usageMock } from "./mock";
import type { SkillCreate, SkillDetail, SkillRead, SkillVersionCreate, SkillVersionRead, UsageRead, UsageSettingsUpdate } from "./types";

registerAiAdminMocks();

export interface AiAdminApi {
  skills(): Promise<SkillRead[]>;
  skill(skillId: string): Promise<SkillDetail>;
  createSkill(body: SkillCreate, idempotencyKey?: string): Promise<SkillDetail>;
  addVersion(skillId: string, body: SkillVersionCreate, idempotencyKey?: string): Promise<SkillVersionRead>;
  evaluate(skillId: string, versionNo: number): Promise<SkillVersionRead>;
  activate(skillId: string, versionNo: number): Promise<SkillDetail>;
  rollback(skillId: string): Promise<SkillDetail>;
  usage(month?: string): Promise<UsageRead>;
  updateUsageSettings(body: UsageSettingsUpdate): Promise<UsageRead>;
  /** CSV of the month's usage events (a link the browser downloads). */
  usageExportUrl(month: string): string;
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

export const httpAiAdmin: AiAdminApi = {
  ...skillsOps,
  // MOCK: GET /ai/usage not in openapi.json (ADR 0210 §9)
  usage: (month) => request<UsageRead>("/ai/usage", { query: { month } }),
  // MOCK: PUT /ai/usage/settings not in openapi.json
  updateUsageSettings: (body) => request<UsageRead>("/ai/usage/settings", { method: "PUT", body }),
  // MOCK: GET /ai/usage/export not in openapi.json (ADR 0210 §9)
  usageExportUrl: (month) => apiUrl("/ai/usage/export", { month, format: "csv" }),
};

export const mockAiAdmin: AiAdminApi = {
  ...skillsOps,
  usage: (month) => usageMock.get(month),
  updateUsageSettings: (body) => usageMock.updateSettings(body),
  usageExportUrl: (month) => `data:text/csv;charset=utf-8,${encodeURIComponent(`month,meter,quantity\n${month},assistant_questions,0\n`)}`,
};

/** The adapter for the current mode (chosen per call, so tests can switch modes). */
export const aiAdminApi: AiAdminApi = byMode({ http: httpAiAdmin, mock: mockAiAdmin });
