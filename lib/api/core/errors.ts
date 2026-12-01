/**
 * RFC 9457 problem details as the backend returns them (`components.schemas.Problem`), mapped to a small set of
 * kinds the UI reacts to. Screens never branch on status codes; they branch on `kind` (or use the shared
 * building blocks, which already do: ConflictDialog for 412, ArchiveDialog for has_dependents, NoAccess for 403…).
 */

/** One 422 validation issue: `loc` is the path to the field, e.g. ["body", "legal_name"]. */
export interface ValidationIssue {
  loc: (string | number)[];
  msg: string;
  type?: string;
}

export interface Problem {
  type?: string;
  title: string;
  status: number;
  /** Safe to show to the person (backend copy). */
  detail?: string | null;
  /** Some endpoints put a stable code at the top level; most put it in `details.code`. */
  code?: string;
  details?: Record<string, unknown> | null;
  errors?: ValidationIssue[] | null;
  /** Quote it to support; matches x-request-id. */
  traceId?: string | null;
  instance?: string;
}

/** A record that still uses the one being archived (409 `has_dependents`). */
export interface Dependent {
  subject_type: string;
  label: string;
  count: number;
  refs: string[];
}

export type ErrorKind =
  | "network"
  | "unauthenticated"
  | "forbidden"
  | "costs_hidden"
  | "not_found"
  | "has_dependents"
  | "archived"
  | "ai_disabled"
  | "conflict"
  | "precondition_failed"
  | "precondition_required"
  | "validation"
  | "too_large"
  | "rate_limited"
  | "unavailable"
  | "server"
  | "unknown";

export function problemCode(p: Problem): string | undefined {
  const fromDetails = p.details && typeof p.details.code === "string" ? p.details.code : undefined;
  return p.code ?? fromDetails;
}

export function errorKind(p: Problem): ErrorKind {
  const code = problemCode(p);
  if (code === "costs_hidden") return "costs_hidden";
  if (code === "has_dependents") return "has_dependents";
  if (code === "subject_archived") return "archived";
  if (code === "ai_feature_disabled") return "ai_disabled";
  switch (p.status) {
    case 0:
      return "network";
    case 401:
      return "unauthenticated";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 409:
      return "conflict";
    case 412:
      return "precondition_failed";
    case 428:
      return "precondition_required";
    case 413:
      return "too_large";
    case 400:
    case 422:
      return "validation";
    case 429:
      return "rate_limited";
    case 502:
    case 503:
    case 504:
      return "unavailable";
    default:
      return p.status >= 500 ? "server" : "unknown";
  }
}

/** English fallbacks for logs and legacy screens. The UI uses the catalogue (`errors.<kind>`) via useErrorText(). */
const FALLBACK: Record<ErrorKind, string> = {
  network: "Can't reach EximFlow. Check your connection and try again.",
  unauthenticated: "Your session ended. Sign in again.",
  forbidden: "Your role doesn't allow this.",
  costs_hidden: "Your role can't see supplier costs.",
  not_found: "This record doesn't exist or was removed.",
  has_dependents: "This is still used by open work.",
  archived: "This record is archived. Restore it to change it.",
  ai_disabled: "This AI feature is switched off for your workspace.",
  conflict: "This conflicts with the record's current state.",
  precondition_failed: "Someone else changed this after you opened it. Reload to see their changes.",
  precondition_required: "Reload the record before changing it.",
  validation: "Some fields need attention.",
  too_large: "This file is too large.",
  rate_limited: "Too many requests. Wait a moment and try again.",
  unavailable: "A connected service isn't responding. Try again in a minute.",
  server: "Something went wrong on our side. Try again.",
  unknown: "Something went wrong.",
};

/** Kinds whose server `detail` is generic or technical; the catalogue text reads better. */
const PREFER_CATALOGUE: ReadonlySet<ErrorKind> = new Set(["network", "unauthenticated", "server", "unavailable", "unknown", "precondition_failed"]);

export class ApiError extends Error {
  readonly status: number;
  readonly problem: Problem;
  readonly kind: ErrorKind;
  readonly code: string | undefined;

  constructor(problem: Problem) {
    const kind = errorKind(problem);
    super(serverDetail(problem, kind) ?? FALLBACK[kind]);
    this.name = "ApiError";
    this.status = problem.status;
    this.problem = problem;
    this.kind = kind;
    this.code = problemCode(problem);
  }

  /** 422 issues keyed by field path: {"legal_name": "Field required", "contacts.0.email": "…"}. First message wins. */
  get fieldErrors(): Record<string, string> {
    return fieldErrorsOf(this.problem);
  }

  /** 409 has_dependents: the open work that still uses the record. */
  get dependents(): Dependent[] {
    const d = this.problem.details?.dependents;
    return Array.isArray(d) ? (d as Dependent[]) : [];
  }

  get traceId(): string | undefined {
    return this.problem.traceId ?? undefined;
  }
}

/**
 * 412: someone else saved the record after you loaded it. Carries the version the server has now
 * (`details.current_version`), so the conflict dialog can say "version 4" and reload exactly that.
 */
export class ConflictError extends ApiError {
  /** The record's version on the server now, if the API said. */
  readonly serverVersion: number | null;

  constructor(problem: Problem) {
    super(problem);
    this.name = "ConflictError";
    const v = problem.details?.current_version;
    this.serverVersion = typeof v === "number" ? v : typeof v === "string" && /^\d+$/.test(v) ? Number(v) : null;
  }
}

/** The right error class for a problem: `ConflictError` for 412, `ApiError` for everything else. */
export function apiErrorFrom(problem: Problem): ApiError {
  return problem.status === 412 ? new ConflictError(problem) : new ApiError(problem);
}

export function isConflictError(err: unknown): err is ConflictError {
  return err instanceof ConflictError;
}

/** The English fallback copy for a kind (logs, tests, and the catalogue's source text). */
export function fallbackText(kind: ErrorKind): string {
  return FALLBACK[kind];
}

/** Every kind, in a stable order (the `common` catalogue has `errors.<kind>` for each). */
export const ERROR_KINDS = Object.keys(FALLBACK) as ErrorKind[];

/** Whether retrying the same request could succeed (network blips, 5xx, 429). 4xx are final. */
export function isRetryable(err: unknown): boolean {
  if (!(err instanceof ApiError)) return false;
  return err.kind === "network" || err.kind === "unavailable" || err.kind === "server" || err.kind === "rate_limited";
}

function serverDetail(p: Problem, kind: ErrorKind): string | undefined {
  if (PREFER_CATALOGUE.has(kind)) return undefined;
  return p.detail ?? undefined;
}

const LOC_ROOTS = new Set(["body", "query", "path", "header"]);

export function fieldErrorsOf(p: Problem): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of p.errors ?? []) {
    const loc = [...issue.loc];
    if (loc.length > 1 && typeof loc[0] === "string" && LOC_ROOTS.has(loc[0])) loc.shift();
    const key = loc.join(".") || "_";
    out[key] ??= issue.msg;
  }
  return out;
}

export function isApiError(err: unknown, kind?: ErrorKind): err is ApiError {
  return err instanceof ApiError && (kind === undefined || err.kind === kind);
}

/**
 * Text for an error, in English. Kept for legacy screens; new UI uses `useErrorText()` from
 * `@/lib/i18n/errors`, which reads the catalogue.
 */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return FALLBACK.unknown;
}

/** The server's own wording when it is meant for people, else undefined (the caller uses the catalogue). */
export function displayDetail(err: ApiError): string | undefined {
  return serverDetail(err.problem, err.kind);
}
