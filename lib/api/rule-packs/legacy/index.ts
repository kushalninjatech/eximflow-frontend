import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockResponse, pickAdapter, request } from "@/lib/api/core";
import * as m from "./mock";
import type {
  LibraryPack,
  NewPackInput,
  PreviewOverrides,
  PreviewResult,
  RuleInput,
  RulePack,
  RulePackSummary,
  RulePackUpdate,
  RuleSuggestion,
  SampleShipment,
} from "./types";

export type * from "./types";
export { isSearch, packMatches, ruleMatches } from "./search";

export interface RulePacksApi {
  /** `q` finds packs by their own text or by any of their rules. */
  list(q?: string): Promise<RulePackSummary[]>;
  get(id: string): Promise<RulePack>;
  /** Replace the draft rules; `publish: true` makes them the next version. */
  update(id: string, body: RulePackUpdate): Promise<RulePack>;
  create(input: NewPackInput): Promise<RulePack>;
  library(): Promise<LibraryPack[]>;
  addFromLibrary(libraryId: string): Promise<RulePack>;
  suggestions(): Promise<RuleSuggestion[]>;
  accept(id: string, rule?: RuleInput): Promise<RuleSuggestion>;
  reject(id: string): Promise<RuleSuggestion>;
  samples(): Promise<{ items: SampleShipment[]; default_for: Record<string, string> }>;
  /** Deterministic evaluation of the pack's rules against a sample shipment (no AI). */
  preview(id: string, shipmentRef: string, overrides: PreviewOverrides): Promise<PreviewResult>;
}

const http: RulePacksApi = {
  // TODO(verify): `q` is not in backend brief §5 for GET /rule-packs.
  list: async (q) => (await request<{ items: RulePackSummary[] }>("/rule-packs", { query: { q: q?.trim() || undefined } })).items,
  get: (id) => request(`/rule-packs/${id}`),
  update: (id, body) => request(`/rule-packs/${id}`, { method: "PUT", body }),
  create: (input) => request("/rule-packs", { method: "POST", body: input }),
  library: async () => (await request<{ items: LibraryPack[] }>("/rule-packs/library")).items,
  addFromLibrary: (libraryId) => request("/rule-packs", { method: "POST", body: { from_library: libraryId } }),
  suggestions: async () => (await request<{ items: RuleSuggestion[] }>("/rule-suggestions")).items,
  accept: (id, rule) => request(`/rule-suggestions/${id}/accept`, { method: "POST", body: rule ? { rule } : {} }),
  reject: (id) => request(`/rule-suggestions/${id}/reject`, { method: "POST", body: {} }),
  samples: () => request("/rule-packs/preview-samples"),
  preview: (id, shipmentRef, overrides) => request(`/rule-packs/${id}/preview`, { method: "POST", body: { shipment_ref: shipmentRef, overrides } }),
};

async function act<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}

const mock: RulePacksApi = {
  list: (q) => mockResponse(m.listPacks(q)),
  get: (id) => act(() => m.getPack(id)),
  update: (id, body) => act(() => m.updatePack(id, body)),
  create: (input) => act(() => m.createPack(input)),
  library: () => mockResponse(m.listLibrary()),
  addFromLibrary: (libraryId) => act(() => m.addFromLibrary(libraryId)),
  suggestions: () => mockResponse(m.listSuggestions()),
  accept: (id, rule) => act(() => m.acceptSuggestion(id, rule)),
  reject: (id) => act(() => m.rejectSuggestion(id)),
  samples: () => mockResponse({ items: m.samples(), default_for: Object.fromEntries(m.listPacks().map((p) => [p.id, m.defaultSampleFor(p.id)])) }),
  preview: (id, shipmentRef, overrides) => act(() => m.preview(id, shipmentRef, overrides)),
};

export const rulePacksApi = pickAdapter({ mock, http });

export const rulePacksKeys = {
  all: ["rule-packs"] as const,
  list: (q = "") => [...rulePacksKeys.all, "list", q] as const,
  pack: (id: string) => [...rulePacksKeys.all, "pack", id] as const,
  library: () => [...rulePacksKeys.all, "library"] as const,
  suggestions: () => [...rulePacksKeys.all, "suggestions"] as const,
  samples: () => [...rulePacksKeys.all, "samples"] as const,
  preview: (id: string, ref: string, o: PreviewOverrides) => [...rulePacksKeys.all, "preview", id, ref, o] as const,
};

export function useRulePacks(q = "") {
  const query = q.trim();
  return useQuery({ queryKey: rulePacksKeys.list(query), queryFn: () => rulePacksApi.list(query), placeholderData: query ? (prev) => prev : undefined });
}

export function useRulePack(id: string | undefined) {
  return useQuery({ queryKey: rulePacksKeys.pack(id ?? ""), queryFn: () => rulePacksApi.get(id as string), enabled: !!id });
}

export function useRuleSuggestions() {
  return useQuery({ queryKey: rulePacksKeys.suggestions(), queryFn: rulePacksApi.suggestions });
}

export function useRuleLibrary(enabled: boolean) {
  return useQuery({ queryKey: rulePacksKeys.library(), queryFn: rulePacksApi.library, enabled });
}

export function usePreviewSamples(enabled: boolean) {
  return useQuery({ queryKey: rulePacksKeys.samples(), queryFn: rulePacksApi.samples, enabled, staleTime: Infinity });
}

export function useRulePreview(id: string, ref: string | undefined, overrides: PreviewOverrides) {
  return useQuery({
    queryKey: rulePacksKeys.preview(id, ref ?? "", overrides),
    queryFn: () => rulePacksApi.preview(id, ref as string, overrides),
    enabled: !!ref,
  });
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: rulePacksKeys.all });
}

export function useUpdateRulePack() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (v: { id: string; body: RulePackUpdate }) => rulePacksApi.update(v.id, v.body), onSuccess: invalidate });
}

export function useCreateRulePack() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (input: NewPackInput) => rulePacksApi.create(input), onSuccess: invalidate });
}

export function useAddFromLibrary() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (libraryId: string) => rulePacksApi.addFromLibrary(libraryId), onSuccess: invalidate });
}

export function useAcceptSuggestion() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (v: { id: string; rule?: RuleInput }) => rulePacksApi.accept(v.id, v.rule), onSuccess: invalidate });
}

export function useRejectSuggestion() {
  const invalidate = useInvalidate();
  return useMutation({ mutationFn: (id: string) => rulePacksApi.reject(id), onSuccess: invalidate });
}

/** Strip server-only flags before sending rules back in a PUT. */
export function toInput(r: RuleInput & { draft?: boolean; from_suggestion?: boolean }): RuleInput {
  return { id: r.id, condition: r.condition, document: r.document, issuer: r.issuer, lead_days: r.lead_days, anchor: r.anchor, if_missing: r.if_missing };
}
