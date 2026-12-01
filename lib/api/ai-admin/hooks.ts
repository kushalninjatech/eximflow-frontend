"use client";

/**
 * Hooks for the AI admin screens: skills and evals (with optimistic activation), the usage meter, and the AI
 * switches (re-exported from lib/api/me, which F0 core owns).
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { opKey } from "@/lib/api/core/ops";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import { aiAdminApi } from "./api";
import { meterView, metersNeedingAttention, rollbackTarget, totalCostUsd } from "./logic";
import type { SkillCreate, SkillDetail, SkillVersionCreate, UsageRead, UsageSettingsUpdate } from "./types";

export { useAiFeatures, useSetAiFeature, useAiFeature, useAiEnabled } from "@/lib/api/me";

export const aiAdminKeys = {
  skills: () => opKey("list_skills"),
  skill: (skill_id: string) => opKey("get_skill", { path: { skill_id } }),
  usage: (month?: string) => ["ai-usage", month ?? "current"] as const,
};

// Live updates: skill changes refresh the skills domain; usage changes refresh the meter.
registerStreamInvalidation("skill.", () => [["skills"]]);
registerStreamInvalidation("ai_usage.", () => [["ai-usage"]]);

export function useSkills() {
  return useQuery({ queryKey: aiAdminKeys.skills(), queryFn: () => aiAdminApi.skills() });
}

export function useSkill(skillId: string | null) {
  return useQuery({ queryKey: aiAdminKeys.skill(skillId ?? ""), queryFn: () => aiAdminApi.skill(skillId!), enabled: !!skillId });
}

export function useCreateSkill() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: SkillCreate) => aiAdminApi.createSkill(body, idem.key()),
    onSuccess: (skill) => {
      idem.reset();
      qc.setQueryData(aiAdminKeys.skill(skill.id), skill);
      return qc.invalidateQueries({ queryKey: ["skills"] });
    },
  });
}

export function useAddSkillVersion(skillId: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: (body: SkillVersionCreate) => aiAdminApi.addVersion(skillId, body, idem.key()),
    onSuccess: () => {
      idem.reset();
      return qc.invalidateQueries({ queryKey: ["skills"] });
    },
  });
}

/** Run a version's eval suite. The result lands on the version (passed/failed, score, cases). */
export function useEvaluateVersion(skillId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (versionNo: number) => aiAdminApi.evaluate(skillId, versionNo),
    onSuccess: (version) => {
      qc.setQueryData<SkillDetail>(aiAdminKeys.skill(skillId), (s) => (s ? { ...s, versions: s.versions.map((v) => (v.id === version.id ? version : v)) } : s));
      return qc.invalidateQueries({ queryKey: ["skills"] });
    },
  });
}

/** Mark `targetId` active and the current one retired, the way the server will. */
function optimisticSwitch(skill: SkillDetail, targetId: string): SkillDetail {
  return {
    ...skill,
    active_version_id: targetId,
    versions: skill.versions.map((v) => (v.id === targetId ? { ...v, status: "active" as const } : v.status === "active" ? { ...v, status: "retired" as const } : v)),
  };
}

function useSwitchMutation(skillId: string, run: (versionNo: number | null) => Promise<SkillDetail>, pick: (skill: SkillDetail, versionNo: number | null) => string | null) {
  const qc = useQueryClient();
  const key = aiAdminKeys.skill(skillId);
  return useMutation({
    mutationFn: run,
    onMutate: async (versionNo: number | null) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<SkillDetail>(key);
      const target = before ? pick(before, versionNo) : null;
      if (before && target) qc.setQueryData<SkillDetail>(key, optimisticSwitch(before, target));
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before);
    },
    onSuccess: (skill) => {
      qc.setQueryData(key, skill);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["skills"] }),
  });
}

/** Activate a version that passed its evals (the server refuses otherwise: eval_required / eval_stale). */
export function useActivateVersion(skillId: string) {
  return useSwitchMutation(
    skillId,
    (versionNo) => aiAdminApi.activate(skillId, versionNo as number),
    (skill, versionNo) => skill.versions.find((v) => v.version_no === versionNo)?.id ?? null,
  );
}

/** Go back to the newest earlier version that passed its evals. */
export function useRollbackSkill(skillId: string) {
  const m = useSwitchMutation(skillId, () => aiAdminApi.rollback(skillId), (skill) => rollbackTarget(skill)?.id ?? null);
  return { ...m, mutate: () => m.mutate(null), mutateAsync: () => m.mutateAsync(null) };
}

/* ---------------------------------------------------------------- usage */

export function useAiUsage(month?: string) {
  const query = useQuery({ queryKey: aiAdminKeys.usage(month), queryFn: () => aiAdminApi.usage(month) });
  const u = query.data;
  const views = u ? u.meters.map((m) => meterView(m, u)) : [];
  return { ...query, meters: views, attention: metersNeedingAttention(views), totalCostUsd: u ? totalCostUsd(u.meters) : null };
}

export function useUpdateUsageSettings() {
  const qc = useQueryClient();
  const key = aiAdminKeys.usage();
  return useMutation({
    mutationFn: (body: UsageSettingsUpdate) => aiAdminApi.updateUsageSettings(body),
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: key });
      const before = qc.getQueryData<UsageRead>(key);
      if (before) {
        qc.setQueryData<UsageRead>(key, {
          ...before,
          behaviour: body.behaviour ?? before.behaviour,
          daily_budget_usd: body.daily_budget_usd === undefined ? before.daily_budget_usd : body.daily_budget_usd,
        });
      }
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(key, ctx.before);
    },
    onSuccess: (u) => qc.setQueryData(key, u),
    onSettled: () => qc.invalidateQueries({ queryKey: ["ai-usage"] }),
  });
}

export function useUsageExportUrl(month: string): string {
  return aiAdminApi.usageExportUrl(month);
}
