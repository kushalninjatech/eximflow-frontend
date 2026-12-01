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

// F0-STANDIN: replace with the session from lib/auth + /me (permissions) and GET /ai/features once F0 core lands them.
export type MockPermission =
  | "trade:read"
  | "trade:write"
  | "documents:write"
  | "approvals:decide"
  | "finance:read"
  | "settings:manage"
  | "records:archived";

export type MockAiFeature = "smart_inbox" | "follow_ups" | "collections";

export interface MockMember {
  id: string;
  name: string;
  initials: string;
  email: string;
  /** Members without trade:read can't be assigned conversations or tasks. */
  can_trade: boolean;
  /** Office / country, for the synthetic team. */
  office: string;
}

/** The synthetic team of Meridian Exports (the demo workspace). Offices in several countries. */
export const MOCK_MEMBERS: readonly MockMember[] = [
  { id: uid("usr", 1), name: "Priya Kapoor", initials: "PK", email: "priya@meridian.example", can_trade: true, office: "Mumbai" },
  { id: uid("usr", 2), name: "Arjun Rao", initials: "AR", email: "arjun@meridian.example", can_trade: true, office: "Mumbai" },
  { id: uid("usr", 3), name: "Nisha Shah", initials: "NS", email: "nisha@meridian.example", can_trade: true, office: "Chennai" },
  { id: uid("usr", 4), name: "Lena Vogel", initials: "LV", email: "lena@meridian.example", can_trade: true, office: "Hamburg" },
  { id: uid("usr", 5), name: "Diego Alvarez", initials: "DA", email: "diego@meridian.example", can_trade: true, office: "São Paulo" },
  { id: uid("usr", 6), name: "Grace Wanjiru", initials: "GW", email: "grace@meridian.example", can_trade: false, office: "Nairobi (finance)" },
];

export const MOCK_ME_ID = MOCK_MEMBERS[0].id;

const ALL_PERMISSIONS: MockPermission[] = ["trade:read", "trade:write", "documents:write", "approvals:decide", "finance:read", "settings:manage", "records:archived"];
const ALL_AI: MockAiFeature[] = ["smart_inbox", "follow_ups", "collections"];

interface SessionState {
  meId: string;
  permissions: Set<MockPermission>;
  ai: Set<MockAiFeature>;
}

const session: SessionState = { meId: MOCK_ME_ID, permissions: new Set(ALL_PERMISSIONS), ai: new Set(ALL_AI) };

export const mockSession = {
  get meId(): string {
    return session.meId;
  },
  can(p: MockPermission): boolean {
    return session.permissions.has(p);
  },
  aiOn(f: MockAiFeature): boolean {
    return session.ai.has(f);
  },
  /** Tests and the dev catalogue: act as a role without some permissions, or with AI features off. */
  configure(opts: { meId?: string; permissions?: MockPermission[]; ai?: MockAiFeature[] }): void {
    if (opts.meId) session.meId = opts.meId;
    if (opts.permissions) session.permissions = new Set(opts.permissions);
    if (opts.ai) session.ai = new Set(opts.ai);
  },
  reset(): void {
    session.meId = MOCK_ME_ID;
    session.permissions = new Set(ALL_PERMISSIONS);
    session.ai = new Set(ALL_AI);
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
