/**
 * Server-side checks the AI assist mock adapters share, so mock mode refuses what the backend refuses:
 * permissions (403), AI switches (409 `ai_feature_disabled`), cost visibility (403 `costs_hidden`) and 422
 * validation with field paths. The person and their permissions come from the demo identity (lib/api/me/mock).
 */
import { apiErrorFrom, type ApiError } from "@/lib/api/core/errors";
import { mockError } from "@/lib/api/core/mock";
import type { Schema } from "@/lib/api/core/typed";
import { mockAiFeatures, mockMe } from "@/lib/api/me/mock";

export type ContractAiFeature = Schema<"AIFeature">;
/**
 * Feature keys from backend ADR 0210 §13 that are not in openapi.json yet (`AIFeature` enum). Their switches live
 * here in mock mode. // MOCK: AIFeature values voice_notes, external_agents, translation not in openapi.json
 */
export type ExtendedAiFeature = "voice_notes" | "external_agents" | "translation";
export type AnyAiFeature = ContractAiFeature | ExtendedAiFeature;

export const EXTENDED_FEATURES: readonly ExtendedAiFeature[] = ["voice_notes", "external_agents", "translation"];

const extended = new Map<ExtendedAiFeature, boolean>();
const extendedListeners = new Set<() => void>();
let extendedVersion = 0;

/** Re-render screens when a mock extended switch changes (useSyncExternalStore). */
export function subscribeExtendedFeatures(fn: () => void): () => void {
  extendedListeners.add(fn);
  return () => extendedListeners.delete(fn);
}
export function extendedFeaturesVersion(): number {
  return extendedVersion;
}
function notifyExtended() {
  extendedVersion += 1;
  extendedListeners.forEach((l) => l());
}

export function isExtendedFeature(key: string): key is ExtendedAiFeature {
  return (EXTENDED_FEATURES as readonly string[]).includes(key);
}

export function setMockExtendedFeature(key: ExtendedAiFeature, enabled: boolean): void {
  extended.set(key, enabled);
  notifyExtended();
}

export function resetMockExtendedFeatures(): void {
  extended.clear();
  notifyExtended();
}

export function mockExtendedFeatureOn(key: ExtendedAiFeature): boolean {
  return extended.get(key) ?? true;
}

export function mockActor() {
  const me = mockMe();
  return { userId: me.user_id, name: me.full_name ?? me.email, role: me.role, permissions: me.permissions as readonly string[] };
}

export function mockHas(permission: string): boolean {
  return mockActor().permissions.includes(permission);
}

export function requirePermission(...permissions: string[]): void {
  const have = mockActor().permissions;
  const missing = permissions.filter((p) => !have.includes(p));
  if (missing.length) throw mockError(403, "Your role doesn't allow this.", { code: "forbidden", missing }, "Forbidden");
}

/** Supplier costs and margins (backend `require_cost_access`). */
export function requireCostAccess(): void {
  const have = mockActor().permissions;
  if (!have.includes("finance:read") && !have.includes("trade:write")) {
    throw mockError(403, "Your role can't see supplier costs.", { code: "costs_hidden" }, "Costs hidden");
  }
}

/** Is an AI feature on (workspace switch and its own switch)? */
export function mockAiOn(key: AnyAiFeature): boolean {
  const all = mockAiFeatures();
  if (!all.enabled) return false;
  if (isExtendedFeature(key)) return mockExtendedFeatureOn(key);
  return all.features.find((f) => f.key === key)?.enabled ?? false;
}

export function requireAi(key: AnyAiFeature): void {
  if (!mockAiOn(key)) {
    throw mockError(409, "This AI feature is switched off for your workspace.", { code: "ai_feature_disabled", feature: key }, "AI feature off");
  }
}

/** A 422 with field errors, the way FastAPI reports them (`loc: ["body", ...path]`). */
export function validationError(fields: Record<string, string>): ApiError {
  return apiErrorFrom({
    title: "Validation error",
    status: 422,
    detail: Object.values(fields)[0] ?? "Some fields need attention.",
    errors: Object.entries(fields).map(([path, msg]) => ({ loc: ["body", ...path.split(".")], msg, type: "value_error" })),
  });
}

/** A 409 with a stable code (`details.code`) and the backend's wording. */
export function conflict(code: string, detail: string, extra: Record<string, unknown> = {}): ApiError {
  return mockError(409, detail, { code, ...extra }, "Conflict");
}

/** A 400 with a stable code. */
export function badRequest(code: string, detail: string, extra: Record<string, unknown> = {}): ApiError {
  return mockError(400, detail, { code, ...extra }, "Bad request");
}
