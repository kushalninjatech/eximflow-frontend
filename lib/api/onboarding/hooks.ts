"use client";

import { useQuery } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { useSetupMutation } from "@/lib/api/setup/query";
import type { OnboardingPatch, OnboardingState } from "./api";
import { onboardingApi } from "./index";

export const onboardingKeys = { state: ["onboarding"] as const };

/** Wizard progress + checklist. Steps read "done" from the real data, so refetch after any step's write. */
export function useOnboarding(options: { enabled?: boolean } = {}) {
  return useQuery({ queryKey: onboardingKeys.state, queryFn: () => onboardingApi().state(), enabled: options.enabled });
}

export function useUpdateOnboarding() {
  return useSetupMutation({
    mutationFn: ({ current, patch }: { current: Pick<OnboardingState, "version">; patch: OnboardingPatch }) => onboardingApi().update(patch, etagFor(current.version)),
    optimistic: [
      {
        key: onboardingKeys.state,
        update: (old, { patch }) => {
          const o = old as OnboardingState | undefined;
          if (!o) return old;
          if ("checklist_dismissed" in patch) return { ...o, checklist: { ...o.checklist, dismissed: patch.checklist_dismissed } };
          if ("trade_lanes" in patch) return { ...o, trade_lanes: patch.trade_lanes };
          if ("step" in patch) return { ...o, steps: { ...o.steps, [patch.step]: { status: patch.status, at: null } } };
          return old;
        },
      },
    ],
    invalidate: () => [onboardingKeys.state],
  });
}
