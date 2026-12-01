import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockNotFound, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { overviewFixture } from "./fixtures";
import { applyPolicy } from "./policy";
import type { Automation, AutomationsOverview, LearnedStatus, PolicyChange } from "./types";

export type * from "./types";
export { LEVELS, LEVEL_LABEL, LEVEL_NOTE, applyPolicy, effectiveLevel } from "./policy";

export interface AutomationsApi {
  overview(): Promise<AutomationsOverview>;
  /** `PUT /automations/{key}/policy` — level, per-action rule, pause, or dismiss a suggestion. */
  setPolicy(key: string, change: PolicyChange): Promise<Automation>;
  /** Confirm or reject a proposed learned fact (`POST /memory/{id}/confirm | /reject`). */
  decideLearned(id: string, decision: "confirm" | "reject"): Promise<void>;
}

const http: AutomationsApi = {
  overview: () => request("/automations"),
  setPolicy: (key, change) => request(`/automations/${encodeURIComponent(key)}/policy`, { method: "PUT", body: change }),
  decideLearned: (id, decision) => request(`/memory/${encodeURIComponent(id)}/${decision}`, { method: "POST" }),
};

/* ---------- mock: module-level state so changes persist across refetches ---------- */

let state: AutomationsOverview = overviewFixture();

/** Test helper: restore the seed data. */
export function resetAutomationsMock() {
  state = overviewFixture();
}

const mock: AutomationsApi = {
  overview: () => mockResponse(state),
  async setPolicy(key, change) {
    const i = state.automations.findIndex((a) => a.key === key);
    if (i < 0) mockNotFound(`Automation ${key}`);
    const updated = applyPolicy(state.automations[i], change);
    state = { ...state, automations: state.automations.map((a, j) => (j === i ? updated : a)) };
    return mockResponse(updated);
  },
  async decideLearned(id, decision) {
    if (!state.learned.some((m) => m.id === id)) mockNotFound(`Learned fact ${id}`);
    const status: LearnedStatus = decision === "confirm" ? "confirmed" : "rejected";
    state = { ...state, learned: state.learned.map((m) => (m.id === id ? { ...m, status } : m)) };
    await mockResponse(null);
  },
};

export const automationsApi = pickAdapter({ mock, http });

export const automationsKeys = {
  all: ["automations"] as const,
  overview: () => [...automationsKeys.all, "overview"] as const,
};

export function useAutomations() {
  return useQuery({ queryKey: automationsKeys.overview(), queryFn: automationsApi.overview });
}

function replaceAutomation(data: AutomationsOverview | undefined, updated: Automation) {
  return data && { ...data, automations: data.automations.map((a) => (a.key === updated.key ? updated : a)) };
}

/** Change a policy with an optimistic update; rolls back if the server refuses. */
export function useSetPolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ key, change }: { key: string; change: PolicyChange }) => automationsApi.setPolicy(key, change),
    onMutate: async ({ key, change }) => {
      await qc.cancelQueries({ queryKey: automationsKeys.overview() });
      const prev = qc.getQueryData<AutomationsOverview>(automationsKeys.overview());
      const current = prev?.automations.find((a) => a.key === key);
      if (current) {
        try {
          qc.setQueryData(automationsKeys.overview(), replaceAutomation(prev, applyPolicy(current, change)));
        } catch {
          // invalid change: let the server answer
        }
      }
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(automationsKeys.overview(), ctx.prev);
    },
    onSuccess: (updated) => qc.setQueryData(automationsKeys.overview(), (d: AutomationsOverview | undefined) => replaceAutomation(d, updated)),
    onSettled: () => qc.invalidateQueries({ queryKey: automationsKeys.overview() }),
  });
}

/** Pause or resume every automation (one policy call each). */
export function usePauseAll() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ keys, paused }: { keys: string[]; paused: boolean }) =>
      Promise.all(keys.map((key) => automationsApi.setPolicy(key, { paused }))),
    onSettled: () => qc.invalidateQueries({ queryKey: automationsKeys.overview() }),
  });
}

export function useDecideLearned() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: "confirm" | "reject" }) => automationsApi.decideLearned(id, decision),
    onMutate: async ({ id, decision }) => {
      await qc.cancelQueries({ queryKey: automationsKeys.overview() });
      const prev = qc.getQueryData<AutomationsOverview>(automationsKeys.overview());
      const status: LearnedStatus = decision === "confirm" ? "confirmed" : "rejected";
      if (prev) qc.setQueryData(automationsKeys.overview(), { ...prev, learned: prev.learned.map((m) => (m.id === id ? { ...m, status } : m)) });
      return { prev };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) qc.setQueryData(automationsKeys.overview(), ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: automationsKeys.overview() }),
  });
}
