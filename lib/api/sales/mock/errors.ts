/**
 * Problems the sales mocks raise, shaped like the backend's (RFC 9457 with `details.code`), so the
 * screens' error handling is exercised in the demo exactly as against the API.
 */
import { mockError } from "@/lib/api/core/mock";
import { versionOf } from "@/lib/api/core/etag";
import type { ApiError } from "@/lib/api/core/errors";
import { CostingError } from "../costing";
import { PricingError } from "../pricing";

export function conflict(detail: string, details?: Record<string, unknown>): ApiError {
  return mockError(409, detail, details, "Conflict");
}

export function unprocessable(detail: string, code?: string, extra?: Record<string, unknown>): ApiError {
  return mockError(422, detail, code ? { code, ...extra } : extra, "Unprocessable");
}

export function forbidden(detail: string, code?: string): ApiError {
  return mockError(403, detail, code ? { code } : undefined, "Forbidden");
}

export function notFound(detail: string): ApiError {
  return mockError(404, detail, undefined, "Not found");
}

export function badRequest(detail: string): ApiError {
  return mockError(400, detail, undefined, "Bad request");
}

/** A record with a version needs `If-Match` on PATCH (428 without it), as the API does. */
export function requireIfMatch(ifMatch: string | null | undefined): number {
  const v = versionOf(ifMatch ?? null);
  if (v === null) throw mockError(428, "Reload the record before changing it.", undefined, "Precondition required");
  return v;
}

/** 412 when the record moved on since it was read. */
export function checkVersion(current: number, ifMatch: string | null | undefined): void {
  if (ifMatch === undefined || ifMatch === null) return;
  const expected = versionOf(ifMatch);
  if (expected !== current) {
    throw mockError(412, "Someone changed this record after you loaded it. Reload and try again.", { current_version: current }, "The record changed since you loaded it");
  }
}

/** Archived records are read-only (ADR 0074). */
export function ensureLive(record: { archived_at?: string | null }): void {
  if (record.archived_at) throw conflict("This record is archived. Restore it first.", { code: "subject_archived" });
}

export interface MockDependent {
  subject_type: string;
  label: string;
  refs: string[];
}

/** 409 `has_dependents`: the open work that still uses the record (W-04 lists it). */
export function ensureNoDependents(deps: MockDependent[]): void {
  const found = deps.filter((d) => d.refs.length);
  if (!found.length) return;
  throw conflict("This is still used by open work. Finish or cancel it first.", {
    code: "has_dependents",
    dependents: found.map((d) => ({ subject_type: d.subject_type, label: d.label, count: d.refs.length, refs: d.refs.slice(0, 5) })),
  });
}

/** Pricing and costing errors become the 422 the API returns. */
export function asProblem(err: unknown): unknown {
  if (err instanceof PricingError || err instanceof CostingError) return unprocessable(err.message, err.code);
  return err;
}

export function guarded<T>(fn: () => T): T {
  try {
    return fn();
  } catch (err) {
    throw asProblem(err);
  }
}
