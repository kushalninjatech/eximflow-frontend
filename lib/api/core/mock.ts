/**
 * Mock adapter helpers. Mock mode (`NEXT_PUBLIC_API_MODE=mock`, the default) must behave like the API: latency,
 * cursor pages, versions + 412 conflicts, archive/restore, problem+json errors. Fixtures are synthetic and times
 * are relative to now (`fromNow`) so countdowns stay live.
 */
import { mockLatencyMs } from "./config";
import { apiErrorFrom, type ApiError, type Problem } from "./errors";
import { etagFor, versionOf } from "./etag";

/** Resolve with a deep copy after simulated latency, so callers can never mutate fixtures in place. */
export async function mockResponse<T>(value: T, latency = mockLatencyMs): Promise<T> {
  if (latency > 0) await new Promise((r) => setTimeout(r, latency));
  return structuredClone(value);
}

/** The ApiError the real API would raise for this problem (412 → ConflictError). */
export function mockError(status: number, detail?: string, details?: Record<string, unknown>, title = "Request failed"): ApiError {
  const problem: Problem = { title, status, detail: detail ?? null, details: details ?? null };
  return apiErrorFrom(problem);
}

export function mockNotFound(what: string): never {
  throw mockError(404, `${what} was not found`, undefined, "Not found");
}

/** ISO timestamp `ms` from now. Mock data is relative to the current time so clocks and countdowns stay live. */
export function fromNow(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

/** YYYY-MM-DD `days` from today (UTC), for date-only fields. */
export function dayFromNow(days: number): string {
  return new Date(Date.now() + days * DAY).toISOString().slice(0, 10);
}

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

/** One page of `items` the way list endpoints answer: opaque cursor = offset. */
export function mockPage<T>(items: readonly T[], opts: { cursor?: string | null; limit?: number } = {}): { items: T[]; next_cursor: string | null } {
  const limit = Math.max(1, Math.min(opts.limit ?? 50, 200));
  const start = opts.cursor ? Math.max(0, Number.parseInt(opts.cursor, 10) || 0) : 0;
  const slice = items.slice(start, start + limit);
  const next = start + limit < items.length ? String(start + limit) : null;
  return { items: structuredClone(slice) as T[], next_cursor: next };
}

/** A record a mock store can hold: an id, and the optimistic-concurrency version most records carry. */
export interface MockRecord {
  id: string;
  version?: number;
  archived_at?: string | null;
  updated_at?: string;
}

export interface MockListOptions<T> {
  q?: string | null;
  /** Fields searched by `q` (case-insensitive substring). */
  searchIn?: (keyof T)[];
  includeArchived?: boolean;
  filter?: (item: T) => boolean;
  sort?: (a: T, b: T) => number;
  cursor?: string | null;
  limit?: number;
}

let seq = 0;
/** A synthetic id: `mockId("pty")` → "pty_mock_0001". */
export function mockId(prefix: string): string {
  seq += 1;
  return `${prefix}_mock_${String(seq).padStart(4, "0")}`;
}

/**
 * In-memory table for a mock adapter: list with search/filter/pages, versioned updates that throw a 412
 * `ConflictError` on a stale `If-Match`, archive/restore, and `reset()` for tests. Every read returns a copy.
 *
 *   const parties = createMockStore(PARTY_FIXTURES);
 *   list:   (q) => mockResponse(parties.page({ q: q.q, searchIn: ["legal_name"], cursor: q.cursor }))
 *   update: (id, body, ifMatch) => mockResponse(parties.update(id, body, ifMatch))
 */
export function createMockStore<T extends MockRecord>(seed: readonly T[] | (() => readonly T[]), opts: { idPrefix?: string; label?: string } = {}) {
  const make = () => structuredClone(typeof seed === "function" ? seed() : seed) as T[];
  let rows: T[] = make();
  const label = opts.label ?? "Record";
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((fn) => fn());

  function find(id: string): T {
    const row = rows.find((r) => r.id === id);
    if (!row) mockNotFound(label);
    return row;
  }

  function checkVersion(row: T, ifMatch?: string | number | null) {
    if (ifMatch === undefined || ifMatch === null || row.version === undefined) return;
    const expected = typeof ifMatch === "number" ? ifMatch : versionOf(ifMatch);
    if (expected !== row.version) {
      throw mockError(412, "Someone changed this record after you loaded it. Reload and try again.", { current_version: row.version }, "The record changed since you loaded it");
    }
  }

  function touch(row: T): T {
    const next = { ...row, updated_at: new Date().toISOString() } as T;
    if (row.version !== undefined) next.version = row.version + 1;
    return next;
  }

  function replace(next: T) {
    rows = rows.map((r) => (r.id === next.id ? next : r));
    changed();
    return structuredClone(next);
  }

  return {
    all(): T[] {
      return structuredClone(rows);
    },
    list(o: MockListOptions<T> = {}): T[] {
      let out = rows.filter((r) => o.includeArchived || !r.archived_at);
      if (o.q && o.searchIn?.length) {
        const q = o.q.toLowerCase();
        out = out.filter((r) => o.searchIn!.some((k) => String(r[k] ?? "").toLowerCase().includes(q)));
      }
      if (o.filter) out = out.filter(o.filter);
      if (o.sort) out = [...out].sort(o.sort);
      return structuredClone(out);
    },
    page(o: MockListOptions<T> = {}) {
      return mockPage(this.list(o), { cursor: o.cursor, limit: o.limit });
    },
    get(id: string): T {
      return structuredClone(find(id));
    },
    has(id: string): boolean {
      return rows.some((r) => r.id === id);
    },
    create(data: Omit<T, "id" | "version"> & Partial<Pick<T, "id" | "version">>): T {
      const now = new Date().toISOString();
      const row = { version: 1, updated_at: now, ...data, id: data.id ?? mockId(opts.idPrefix ?? "rec") } as T;
      rows = [row, ...rows];
      changed();
      return structuredClone(row);
    },
    /** Merge `patch` into the record; a stale `ifMatch` (ETag or version) throws a 412 ConflictError. */
    update(id: string, patch: Partial<T>, ifMatch?: string | number | null): T {
      const row = find(id);
      checkVersion(row, ifMatch);
      if (row.archived_at) throw mockError(409, "This record is archived. Restore it to change it.", { code: "subject_archived" });
      return replace(touch({ ...row, ...patch, id: row.id, version: row.version } as T));
    },
    archive(id: string, ifMatch?: string | number | null): T {
      const row = find(id);
      checkVersion(row, ifMatch);
      return replace(touch({ ...row, archived_at: new Date().toISOString() }));
    },
    restore(id: string, ifMatch?: string | number | null): T {
      const row = find(id);
      checkVersion(row, ifMatch);
      return replace(touch({ ...row, archived_at: null }));
    },
    remove(id: string): void {
      find(id);
      rows = rows.filter((r) => r.id !== id);
      changed();
    },
    /** The ETag the API would send for this record now. */
    etag(id: string): string | null {
      const v = find(id).version;
      return v === undefined ? null : etagFor(v);
    },
    subscribe(fn: () => void): () => void {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    reset(): void {
      rows = make();
      changed();
    },
  };
}

export type MockStore<T extends MockRecord> = ReturnType<typeof createMockStore<T>>;
