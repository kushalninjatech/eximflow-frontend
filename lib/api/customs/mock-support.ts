/**
 * What the customs, LC and bank mocks share with the API's behaviour: problem+json errors with the backend's
 * codes and copy, `If-Match` handling (428 without it, 412 when stale), role permissions from the demo identity,
 * the acting person, and "today" in UTC (the backend's `clock.now().date()`).
 */
import { getApiMode } from "@/lib/api/core/config";
import { mockError, mockResponse } from "@/lib/api/core/mock";
import { versionOf } from "@/lib/api/core/etag";
import { currentDemo } from "@/lib/auth/demo";
import { ROLE_PERMISSIONS, type Permission } from "@/lib/permissions-map";
import { SYSTEM_USER } from "./directory";

/** 422 with a stable code (and any extra details). */
export function unprocessable(detail: string, code?: string, extra: Record<string, unknown> = {}): never {
  throw mockError(422, detail, code ? { code, ...extra } : Object.keys(extra).length ? extra : undefined, "Some fields need attention");
}

/** 409 with a stable code. */
export function conflict(detail: string, code?: string, extra: Record<string, unknown> = {}): never {
  throw mockError(409, detail, code ? { code, ...extra } : Object.keys(extra).length ? extra : undefined, "Conflicts with the record's current state");
}

export function notFound(detail: string): never {
  throw mockError(404, detail, undefined, "Not found in your workspace");
}

/** 409 has_dependents in the shape `ApiError.dependents` reads. */
export function hasDependents(detail: string, dependents: { subject_type: string; label: string; count: number; refs: string[] }[]): never {
  throw mockError(409, detail, { code: "has_dependents", dependents }, "Still in use");
}

/** The version in `If-Match`; 428 when the header is missing (the API requires it on these writes). */
export function requireIfMatch(ifMatch: string | null | undefined): number {
  const v = versionOf(ifMatch ?? null);
  if (v === null) throw mockError(428, "Send If-Match with the version you loaded.", { code: "precondition_required" }, "Precondition required");
  return v;
}

/** 412 when `expected` isn't the record's version (backend `ensure_version`). */
export function ensureVersion(expected: number, actual: number): void {
  if (expected !== actual) {
    throw mockError(412, "Someone changed this record after you loaded it. Reload and try again.", { current_version: actual }, "The record changed since you loaded it");
  }
}

/** The signed-in demo person's permissions; everything when nobody is signed in (unit tests). */
export function currentPermissions(): readonly Permission[] | null {
  const demo = currentDemo();
  return demo ? ROLE_PERMISSIONS[demo.identity.role] : null;
}

/** 403 unless the demo person holds one of `perms` (the backend's `require` / `require_any`). */
export function requirePermission(...perms: Permission[]): void {
  const held = currentPermissions();
  if (!held) return;
  if (perms.some((p) => held.includes(p))) return;
  throw mockError(403, "Your role doesn't allow this.", { code: "forbidden", required: perms }, "Forbidden");
}

export function actorId(): string {
  return currentDemo()?.identity.userId ?? SYSTEM_USER;
}

/** Today's date (UTC), YYYY-MM-DD. */
export function todayIso(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

export function addDaysIso(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Run a mock operation like the API: latency first, then the handler (so its errors arrive asynchronously),
 * then a deep copy of the result.
 */
export async function run<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}

/**
 * One interface, two adapters: pick the mock or http implementation at call time, so tests can flip
 * `setApiMode()` without reloading modules.
 */
export function switchable<T extends object>(adapters: { mock: T; http: T }): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const impl = getApiMode() === "http" ? adapters.http : adapters.mock;
      return impl[prop as keyof T];
    },
  });
}
