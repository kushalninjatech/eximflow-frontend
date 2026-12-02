/**
 * Small helpers shared by the Home and work, Inbox and Messages data layers (operations, inbox, messages).
 *
 * - `byMode`: an adapter object that picks the mock or http implementation on every call (so tests and the
 *   dev catalogue can flip `setApiMode()` at runtime).
 * - `mockSession`: who "I" am in mock mode, my permissions and which AI features are on.
 * - Problem helpers that raise exactly what the backend raises (status + `details.code`).
 * - Deterministic synthetic UUIDs so fixtures satisfy `format: uuid` fields and stay stable across reloads.
 */
import { getApiMode, mockError, type ApiError } from "@/lib/api/core";
import { mockAiFeatures } from "@/lib/api/me/mock";
import { emitMockStreamEvent } from "@/lib/api/stream/mock";
import type { AiFeatureKey } from "@/lib/api/me";
import { DEMO_IDENTITIES, currentDemo } from "@/lib/auth/demo";
import { ROLE_PERMISSIONS, type Permission, type Role } from "@/lib/permissions-map";

/** An object whose methods run the mock or the http adapter, chosen when each method is called. */
export function byMode<T extends object>(adapters: { mock: T; http: T }): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const impl = getApiMode() === "http" ? adapters.http : adapters.mock;
      const value = (impl as Record<PropertyKey, unknown>)[prop];
      return typeof value === "function" ? value.bind(impl) : value;
    },
  });
}

/* ------------------------------------------------------------------ synthetic ids */

/**
 * A stable synthetic UUID (v4 layout): `uid("thr", 3)` → `"7468722d-0000-4000-8000-000000000003"`.
 * The first group encodes a short namespace so ids from different fixtures never collide.
 */
export function uid(ns: string, n: number): string {
  const hex = Array.from(ns.slice(0, 4).padEnd(4, "-"))
    .map((c) => c.charCodeAt(0).toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 8);
  return `${hex}-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
}

let seq = 0;
/** A fresh synthetic UUID for records created in mock mode. */
export function newUid(ns: string): string {
  seq += 1;
  return uid(ns, 0x10_0000 + seq);
}

/* ------------------------------------------------------------------ mock session */

/*
 * Who "I" am in mock mode comes from F0's demo sign-in (lib/auth/demo `currentDemo()`), my permissions from the
 * role (lib/permissions-map, as `GET /me` answers) and AI switches from the mock `GET /ai/features`. Tests can
 * override any of them with `mockSession.configure()`.
 */
export type MockPermission = Permission;
export type MockAiFeature = AiFeatureKey;

export interface MockMember {
  id: string;
  name: string;
  initials: string;
  email: string;
  role: Role;
  /** Conversations and tasks can only go to members who can read trade records. */
  can_trade: boolean;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

/** The demo workspace's people (F0 demo identities), owner first. */
export const MOCK_MEMBERS: readonly MockMember[] = (["demo_owner", "demo_ops", "demo_ops2", "demo_sales", "demo_purchasing", "demo_finance", "demo_admin", "demo_viewer"] as const).map((k) => {
  const d = DEMO_IDENTITIES[k];
  return { id: d.userId, name: d.name, initials: initials(d.name), email: d.email, role: d.role, can_trade: ROLE_PERMISSIONS[d.role].includes("trade:read") };
});

/** "Me" when nobody is signed in (unit tests): the owner. */
export const MOCK_ME_ID = MOCK_MEMBERS[0].id;

interface Overrides {
  meId?: string;
  permissions?: ReadonlySet<Permission>;
  ai?: ReadonlySet<AiFeatureKey>;
}

let overrides: Overrides = {};

function currentRole(): Role {
  const id = mockSession.meId;
  return MOCK_MEMBERS.find((m) => m.id === id)?.role ?? "owner";
}

export const mockSession = {
  get meId(): string {
    return overrides.meId ?? currentDemo()?.identity.userId ?? MOCK_ME_ID;
  },
  can(p: Permission): boolean {
    return overrides.permissions ? overrides.permissions.has(p) : ROLE_PERMISSIONS[currentRole()].includes(p);
  },
  aiOn(f: AiFeatureKey): boolean {
    if (overrides.ai) return overrides.ai.has(f);
    return mockAiFeatures().features.find((x) => x.key === f)?.enabled ?? false;
  },
  /** Tests and the dev catalogue: act as someone else, with other permissions, or with only some AI features on. */
  configure(opts: { meId?: string; permissions?: Permission[]; ai?: AiFeatureKey[] }): void {
    overrides = {
      ...overrides,
      ...(opts.meId ? { meId: opts.meId } : {}),
      ...(opts.permissions ? { permissions: new Set(opts.permissions) } : {}),
      ...(opts.ai ? { ai: new Set(opts.ai) } : {}),
    };
  },
  reset(): void {
    overrides = {};
  },
};

export function memberById(id: string | null | undefined): MockMember | undefined {
  return id ? MOCK_MEMBERS.find((m) => m.id === id) : undefined;
}

/* ------------------------------------------------------------------ problems (as the backend raises them) */

export function badRequest(detail: string, details?: Record<string, unknown>): ApiError {
  return mockError(400, detail, details, "Bad request");
}

export function invalid(detail: string, details?: Record<string, unknown>): ApiError {
  return mockError(422, detail, details, "Validation failed");
}

export function conflict(detail: string, details?: Record<string, unknown>): ApiError {
  return mockError(409, detail, details, "Conflict");
}

export function forbidden(permission: MockPermission): ApiError {
  return mockError(403, "Your role doesn't allow this.", { code: "forbidden", permission }, "Forbidden");
}

export function notFound(detail: string): ApiError {
  return mockError(404, detail, undefined, "Not found");
}

export function aiDisabled(feature: MockAiFeature): ApiError {
  return mockError(409, "This AI feature is switched off for your workspace.", { code: "ai_feature_disabled", feature, reason: "switched_off" }, "AI feature off");
}

export function requirePermission(p: MockPermission): void {
  if (!mockSession.can(p)) throw forbidden(p);
}

/**
 * The backend's `If-Match` rule (app/core/http.py): writes to versioned records must send it (428 when missing),
 * it must be one of our ETags, and it must match the version now (412 with `current_version`).
 */
export function checkIfMatch(ifMatch: string | undefined | null, version: number): void {
  if (!ifMatch || !ifMatch.trim()) throw mockError(428, "Send the If-Match header from your last read.", undefined, "Precondition required");
  const m = /^(?:W\/)?"(\d+)"$/.exec(ifMatch.trim());
  if (!m) throw mockError(412, "If-Match must be an ETag returned by this API.", { current_version: version }, "Precondition failed");
  if (Number(m[1]) !== version) {
    throw mockError(412, "Someone changed this record after you loaded it. Reload and try again.", { current_version: version }, "The record changed since you loaded it");
  }
}

/** `{items, next_cursor}` from an already filtered + sorted array (opaque cursor = offset), as list endpoints answer. */
export function pageOf<T>(items: readonly T[], cursor?: string | null, limit?: number | null): { items: T[]; next_cursor: string | null } {
  const size = Math.max(1, Math.min(limit ?? 50, 200));
  const start = cursor ? Math.max(0, Number.parseInt(cursor, 10) || 0) : 0;
  const slice = items.slice(start, start + size);
  return { items: structuredClone(slice) as T[], next_cursor: start + size < items.length ? String(start + size) : null };
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Newest first by an ISO timestamp field (nulls last), then id for a stable order. */
export function byNewest<T extends { id: string }>(at: (t: T) => string | null | undefined) {
  return (a: T, b: T): number => {
    const x = at(a) ?? "";
    const y = at(b) ?? "";
    if (x !== y) return x < y ? 1 : -1;
    return a.id < b.id ? 1 : -1;
  };
}

/* ------------------------------------------------------------------ live updates in mock mode */

/** After a mock mutation, tell other screens (F0's mock stream → registry invalidations), as the backend's events do. */
export function emitMock(type: string, subject_type: string | null = null, subject_id: string | null = null, payload: Record<string, unknown> = {}): void {
  emitMockStreamEvent({ type, subject_type, subject_id, actor_type: "human", actor_id: mockSession.meId, payload });
}
