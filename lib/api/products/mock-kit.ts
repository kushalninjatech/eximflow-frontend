/**
 * Small helpers the mock adapters of products, price lists, purchasing and stock share: deterministic
 * UUID-shaped ids, problem+json errors the way the backend raises them, and version checks (ETag/If-Match).
 */
import { apiErrorFrom, type ApiError, type Dependent, type ValidationIssue } from "@/lib/api/core/errors";
import { versionOf } from "@/lib/api/core/etag";
import { currentDemo } from "@/lib/auth/demo";
import { dayKey } from "@/lib/dates";
import { ROLE_PERMISSIONS } from "@/lib/permissions-map";

/** A stable UUID-shaped id for fixtures: `fixtureId(0x11, 3)` → "00000011-0000-7000-8000-000000000003". */
export function fixtureId(kind: number, n: number): string {
  return `${kind.toString(16).padStart(8, "0")}-0000-7000-8000-${n.toString(16).padStart(12, "0")}`;
}

let seq = 0x1000;
/** A fresh UUID-shaped id for records created in mock mode. */
export function newId(kind: number): string {
  seq += 1;
  return fixtureId(kind, seq);
}

/** 422 with a stable `details.code` (and optional field issues), as `UnprocessableError` answers. */
export function unprocessable(code: string, detail: string, extra: Record<string, unknown> = {}, errors?: ValidationIssue[]): ApiError {
  return apiErrorFrom({ title: "Unprocessable", status: 422, detail, details: { code, ...extra }, errors: errors ?? null });
}

/** 422 for one field, the shape FastAPI validation errors take (`loc: ["body", field]`). */
export function fieldError(field: string | (string | number)[], msg: string, code = "validation"): ApiError {
  const loc = ["body", ...(Array.isArray(field) ? field : [field])];
  return apiErrorFrom({ title: "Validation error", status: 422, detail: msg, details: { code }, errors: [{ loc, msg, type: code }] });
}

/** 409 with a stable code (bad transition, archived, not a draft…). */
export function conflict(code: string, detail: string, extra: Record<string, unknown> = {}): ApiError {
  return apiErrorFrom({ title: "Conflict", status: 409, detail, details: { code, ...extra } });
}

/** 409 `has_dependents`: the open work that still uses the record (ArchiveDialog lists it). */
export function hasDependents(detail: string, dependents: Dependent[]): ApiError {
  return apiErrorFrom({ title: "Still in use", status: 409, detail, details: { code: "has_dependents", dependents } });
}

/** 412 with a code (e.g. `classification_missing`: an update of something that doesn't exist yet). */
export function preconditionFailed(code: string, detail: string): ApiError {
  return apiErrorFrom({ title: "Precondition failed", status: 412, detail, details: { code } });
}

export function notFound(what: string): ApiError {
  return apiErrorFrom({ title: "Not found", status: 404, detail: `${what} not found.` });
}

export function forbidden(detail: string, code?: string): ApiError {
  return apiErrorFrom({ title: "Forbidden", status: 403, detail, details: code ? { code } : null });
}

/**
 * The backend's `ensure_version`: 428 without a precondition where one is required, 412 when stale.
 * `ifMatch` is an ETag (`W/"3"`) or a version number.
 */
export function checkVersion(current: number, ifMatch: string | number | null | undefined, required = true): void {
  if (ifMatch === undefined || ifMatch === null || ifMatch === "") {
    if (required) throw apiErrorFrom({ title: "Precondition required", status: 428, detail: "Send the If-Match header from your last read." });
    return;
  }
  const expected = typeof ifMatch === "number" ? ifMatch : versionOf(ifMatch);
  if (expected !== current) {
    throw apiErrorFrom({
      title: "The record changed since you loaded it",
      status: 412,
      detail: "Someone changed this record after you loaded it. Reload and try again.",
      details: { current_version: current },
    });
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** Today as YYYY-MM-DD in the workspace's time zone (the backend's "workspace day" for `order_date` defaults,
 * validity and "not in the future" checks), so the mock and the screens agree around midnight UTC. */
export function todayIso(): string {
  return dayKey(Date.now());
}

/** Opaque cursor = offset, like `mockPage`, for lists the mock filters itself. */
export function pageOf<T>(items: readonly T[], cursor?: string | null, limit?: number | null): { items: T[]; next_cursor: string | null } {
  const size = Math.max(1, Math.min(limit ?? 50, 200));
  const start = cursor ? Math.max(0, Number.parseInt(cursor, 10) || 0) : 0;
  const slice = items.slice(start, start + size);
  return { items: structuredClone(slice) as T[], next_cursor: start + size < items.length ? String(start + size) : null };
}

/** Case-insensitive "contains" over several fields. */
export function matchesQuery(q: string | null | undefined, ...fields: (string | null | undefined)[]): boolean {
  if (!q) return true;
  const needle = q.trim().toLowerCase();
  return fields.some((f) => (f ?? "").toLowerCase().includes(needle));
}

/* ---------------- who is calling (mock mode) ---------------- */

/** Every permission (backend Role.OWNER). */
export const ALL_PERMISSIONS = [
  "tenant:read",
  "tenant:manage",
  "members:manage",
  "audit:read",
  "master:read",
  "master:write",
  "trade:read",
  "trade:write",
  "documents:write",
  "approvals:decide",
  "automations:manage",
  "finance:read",
  "finance:write",
  "integrations:manage",
  "settings:manage",
  "workspace:data",
  "bank:reveal",
  "bank:write",
  "bank:verify",
  "records:archived",
  "documents:finalize",
] as const;

let override: Set<string> | null = null;

/** The demo person's permissions in mock mode: a test's override, else the signed-in demo person's role (the
 * `ef_demo_subject` cookie in the browser), else the owner's. */
function viewerPermissions(): ReadonlySet<string> {
  if (override) return override;
  const role = currentDemo()?.identity.role;
  return new Set(role ? ROLE_PERMISSIONS[role] : ALL_PERMISSIONS);
}

/** Tests switch roles with this. `null` goes back to the signed-in demo person (the owner when nobody is). */
export function setMockPermissions(perms: readonly string[] | null): void {
  override = perms ? new Set(perms) : null;
}

export function mockCan(permission: string): boolean {
  return viewerPermissions().has(permission);
}

/** 403 unless the demo person holds `permission` (the router's `require(...)`). */
export function requirePermission(permission: string): void {
  if (!viewerPermissions().has(permission)) throw forbidden(`Your role doesn't allow this (needs ${permission}).`, "forbidden");
}

/** Supplier costs, PO amounts and margins (backend `can_see_costs`): finance:read or trade:write. */
export function mockCostsVisible(): boolean {
  const perms = viewerPermissions();
  return perms.has("finance:read") || perms.has("trade:write");
}

/** The version an `If-Match` init carries, for mock op handlers; 428 when the write needs one and has none. */
export function versionFrom(ifMatch: string | undefined): number {
  const m = /^(?:W\/)?"(\d+)"$/.exec(ifMatch ?? "");
  if (!m) checkVersion(0, null);
  return Number(m![1]);
}
