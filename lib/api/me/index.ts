/**
 * The signed-in session's gates (plan §2): who I am (`GET /me`), my workspaces, nav counts, AI features
 * (`GET /ai/features`) and country packs (`GET /country-packs`, `/country-packs/{code}`, `/registration-types`).
 * Every hook works in mock mode (lib/api/me/mock.ts answers as the demo person signed in) and http mode.
 */
import { useQuery } from "@tanstack/react-query";
import { getApiMode, mockResponse, request } from "@/lib/api/core";
import { useOp, useOpMutation } from "@/lib/api/core/hooks";
import type { OpResult } from "@/lib/api/core/ops";
import type { Schema } from "@/lib/api/core/typed";
import { listApprovals as listApprovalsMock } from "@/lib/api/approvals/mock/state";
import { registerMeMocks } from "./mock";

registerMeMocks();

export type Me = OpResult<"me">;
export type Tenant = Schema<"TenantRead">;
export type Workspace = Schema<"WorkspaceSummary">;
export type AiFeatureKey = Schema<"AIFeature">;
export type AiFeature = Schema<"AIFeatureRead">;
export type AiFeatures = Schema<"AIFeaturesRead">;
export type CountryPackSummary = Schema<"CountryPackSummary">;
export type CountryPack = Schema<"CountryPackDetail">;
export type RegistrationType = Schema<"RegistrationTypeRead">;

/* ---------------- me ---------------- */

const FIVE_MIN = 5 * 60_000;

/** The signed-in person, their role, permissions and workspace. Cached for 5 minutes; `["me"]` invalidates it. */
export function useMe(options: { enabled?: boolean } = {}) {
  return useOp("me", undefined, { staleTime: FIVE_MIN, enabled: options.enabled });
}

/** Update my profile: name, phone, language, time zone. */
export function useUpdateMe() {
  return useOpMutation("update_me", { invalidate: ["me"] });
}

/** Workspaces I belong to (workspace switcher). */
export function useWorkspaces() {
  return useOp("list_my_workspaces", undefined, { staleTime: FIVE_MIN });
}

/* ---------------- nav counts ---------------- */

/** Sidebar badges. */
export interface NavCounts {
  approvals: number;
  shipments: number;
  orders: number;
  inbox: number;
  tasks: number;
}

export interface MeApi {
  navCounts(): Promise<NavCounts>;
}

const http: MeApi = {
  // MOCK: GET /me/nav-counts not in openapi.json
  navCounts: () => request<NavCounts>("/me/nav-counts"),
};

const mock: MeApi = {
  navCounts: () => mockResponse({ approvals: listApprovalsMock({ status: "pending" }).counts.all, shipments: 38, orders: 9, inbox: 14, tasks: 6 }),
};

export const meApi: MeApi = { navCounts: () => (getApiMode() === "http" ? http : mock).navCounts() };

export const meKeys = { me: ["me"] as const, navCounts: ["me", "nav-counts"] as const };

export function useNavCounts() {
  return useQuery({ queryKey: meKeys.navCounts, queryFn: meApi.navCounts, staleTime: 30_000 });
}

/* ---------------- AI features ---------------- */

/** Every AI feature and the workspace-wide switch. */
export function useAiFeatures() {
  return useOp("list_ai_features", undefined, { staleTime: FIVE_MIN });
}

export interface AiGate {
  /** The feature runs now (workspace AI on and this feature on). False while loading. */
  enabled: boolean;
  loading: boolean;
  /** Why it is off, in the backend's words ("AI is off for this workspace"). */
  reason: string | null;
  /** The manual way to do the same job, shown where the AI surface would be. */
  manual: string | null;
  feature: AiFeature | null;
}

/** Gate for one AI surface: `const ai = useAiFeature("document_check"); if (!ai.enabled) show the manual path`. */
export function useAiFeature(key: AiFeatureKey): AiGate {
  const q = useAiFeatures();
  const feature = q.data?.features.find((f) => f.key === key) ?? null;
  return {
    enabled: !!feature?.enabled,
    loading: q.isPending,
    reason: feature && !feature.enabled ? feature.reason_label : q.data && !q.data.enabled ? q.data.reason_label : null,
    manual: feature?.manual ?? null,
    feature,
  };
}

/** Workspace-wide AI switch. */
export function useAiEnabled(): { enabled: boolean; loading: boolean; reason: string | null } {
  const q = useAiFeatures();
  return { enabled: !!q.data?.enabled, loading: q.isPending, reason: q.data && !q.data.enabled ? q.data.reason_label : null };
}

/** Turn one AI feature on or off (admins; Settings › AI). */
export function useSetAiFeature() {
  return useOpMutation("set_ai_feature", { invalidate: ["ai"] });
}

/* ---------------- country packs ---------------- */

/** Packs available, the home pack and the ones enabled for this workspace. */
export function useCountryPacks() {
  return useOp("list_country_packs", undefined, { staleTime: 30 * 60_000 });
}

/** One pack's metadata: tax ids, declarations, registrations, programmes, realisation and remittance rules. */
export function useCountryPack(code: string | null | undefined) {
  return useOp("get_country_pack", { path: { code: code ?? "" } }, { enabled: !!code, staleTime: 30 * 60_000 });
}

/** Registration types for a country (field schema for PackForm: label, hint, expires, multiple). */
export function useRegistrationTypes(country: string | null | undefined) {
  return useOp("list_registration_types", { query: { country: country ?? undefined } }, { enabled: !!country, staleTime: 30 * 60_000 });
}

/** Enable or disable packs for the workspace (Settings › Countries). */
export function useSetCountryPacks() {
  return useOpMutation("set_workspace_country_packs", { invalidate: ["country-packs", "workspace"] });
}

export { setMockWorkspaceAi, resetMockGates } from "./mock";
export { usePreferences, type Preferences } from "./preferences";
