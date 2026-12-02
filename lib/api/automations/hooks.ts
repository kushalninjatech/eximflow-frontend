"use client";

/** Hooks for the Automations page (AI-06). Pause/resume is optimistic on the AI switches. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useAiFeatures } from "@/lib/api/me";
import { opKey } from "@/lib/api/core/ops";
import type { AutomationKey } from "@/lib/api/autonomy/catalogue";
import { autonomyKeys } from "@/lib/api/autonomy/keys";
import { automationsApi } from "./adapter";
import { automationViews } from "./logic";
import type { AIFeaturesRead } from "./types";

export function useAutomations(enabled = true) {
  return useQuery({ queryKey: autonomyKeys.automationList(), queryFn: ({ signal }) => automationsApi.list({ signal }), enabled });
}

/** Automations joined with their switches (paused, why, the manual way). */
export function useAutomationViews() {
  const list = useAutomations();
  const features = useAiFeatures();
  return { ...list, data: list.data ? automationViews(list.data, features.data) : undefined, features };
}

export function usePauseAutomation() {
  const qc = useQueryClient();
  const featuresKey = opKey("list_ai_features");
  return useMutation({
    mutationFn: ({ key, paused }: { key: AutomationKey; paused: boolean }) => automationsApi.setPaused(key, paused),
    onMutate: async ({ key, paused }) => {
      await qc.cancelQueries({ queryKey: featuresKey });
      const prev = qc.getQueryData<AIFeaturesRead>(featuresKey);
      if (prev) qc.setQueryData<AIFeaturesRead>(featuresKey, { ...prev, features: prev.features.map((f) => (f.key === key ? { ...f, enabled: !paused, workspace_enabled: !paused } : f)) });
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(featuresKey, ctx.prev);
    },
    onSuccess: (data) => qc.setQueryData(featuresKey, data),
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ["ai"] }), qc.invalidateQueries({ queryKey: autonomyKeys.automations })]),
  });
}

/** "Pause all automations" (the workspace AI switch): every AI surface disappears, manual twins carry on. */
export function usePauseAll() {
  const qc = useQueryClient();
  const featuresKey = opKey("list_ai_features");
  return useMutation({
    mutationFn: (paused: boolean) => automationsApi.setAllPaused(paused),
    onSuccess: (data) => qc.setQueryData(featuresKey, data),
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: ["ai"] }), qc.invalidateQueries({ queryKey: autonomyKeys.automations })]),
  });
}
