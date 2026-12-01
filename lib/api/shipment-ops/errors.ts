/**
 * The problems the shipment-ops mocks raise, shaped like the backend's (problem+json with `details.code`), so
 * screens meet the same `ApiError.kind` and codes in mock and http mode. Also the demo actor and the permission
 * check the API makes (trade:read / trade:write, approvals:decide for sending).
 */
import { apiErrorFrom, type ApiError } from "@/lib/api/core/errors";
import { mockError } from "@/lib/api/core/mock";
import { currentDemo } from "@/lib/auth/demo";
import { ROLE_PERMISSIONS, type Permission } from "@/lib/permissions-map";

export function conflict(code: string, detail: string, details: Record<string, unknown> = {}): ApiError {
  return mockError(409, detail, { code, ...details }, "Conflict");
}

export function unprocessable(code: string, detail: string, details: Record<string, unknown> = {}): ApiError {
  return mockError(422, detail, { code, ...details }, "Can't be processed");
}

export function badRequest(detail: string, field?: string): ApiError {
  return mockError(400, detail, field ? { field } : undefined, "Bad request");
}

/** A 422 with field errors, as FastAPI reports a failed schema validator (`loc: ["body", …]`). */
export function invalid(issues: { field: string; msg: string }[]): ApiError {
  return apiErrorFrom({
    title: "Validation failed",
    status: 422,
    detail: issues[0]?.msg ?? "Some fields need attention.",
    errors: issues.map((i) => ({ loc: ["body", ...i.field.split(".").map((p) => (/^\d+$/.test(p) ? Number(p) : p))], msg: i.msg, type: "value_error" })),
  });
}

export function notFound(what: string): ApiError {
  return mockError(404, `${what} was not found`, undefined, "Not found");
}

/** The signed-in demo person's user id (owner when nobody is signed in, as the mock proxy does). */
export function actorId(): string {
  return currentDemo()?.identity.userId ?? "0190f0d4-7c1a-7000-8000-000000000001";
}

/** 403 unless the demo role has every permission (the API's `require(...)`). */
export function requirePermission(...perms: Permission[]): void {
  const role = currentDemo()?.identity.role ?? "owner";
  const granted = ROLE_PERMISSIONS[role] ?? [];
  const missing = perms.filter((p) => !granted.includes(p));
  if (missing.length) throw mockError(403, `Your role doesn't allow this (needs ${missing.join(", ")}).`, { code: "forbidden", missing }, "Forbidden");
}
