/**
 * Plumbing shared by the shipment-ops domains: write options, the shipment ETag that every write returns, and
 * the per-call choice between the http and mock adapter (so tests can switch with `setApiMode`).
 */
import { getApiMode, mockLatencyMs } from "@/lib/api/core/config";
import { etagFor } from "@/lib/api/core/etag";
import { callOpWithMeta, type OperationId, type OpArgs, type OpResult } from "@/lib/api/core/ops";

export interface WriteOpts {
  /** The shipment's ETag (`W/"<version>"`): sub-resource writes check the shipment's version (412 when stale). */
  ifMatch?: string | null;
  idempotencyKey?: string;
  signal?: AbortSignal;
}

/** A write's result and the shipment's ETag after it (send it as `ifMatch` on the next write). */
export interface Versioned<T> {
  data: T;
  etag: string | null;
}

/** http: call an operation and keep the ETag header. */
export async function withEtag<K extends OperationId>(id: K, ...args: OpArgs<K>): Promise<Versioned<OpResult<K>>> {
  const r = await callOpWithMeta(id, ...args);
  return { data: r.data, etag: r.etag };
}

/** mock: the result with the ETag of the shipment's new version. */
export function versioned<T>(data: T, version: number): Versioned<T> {
  return { data: structuredClone(data), etag: etagFor(version) };
}

type AnyMethod = (...args: unknown[]) => unknown;

/** An object whose methods delegate to the http or mock implementation chosen at call time. */
export function byMode<T extends object>(http: T, mock: T): T {
  return Object.fromEntries(
    Object.keys(mock).map((name) => [name, (...args: unknown[]) => ((getApiMode() === "http" ? http : mock)[name as keyof T] as AnyMethod)(...args)]),
  ) as T;
}

/** `ifMatch`/`idempotencyKey`/`signal` for a typed operation call (drops empty values). */
export function extra(opts: WriteOpts | undefined): { ifMatch?: string; idempotencyKey?: string; signal?: AbortSignal } {
  return {
    ...(opts?.ifMatch ? { ifMatch: opts.ifMatch } : {}),
    ...(opts?.idempotencyKey ? { idempotencyKey: opts.idempotencyKey } : {}),
    ...(opts?.signal ? { signal: opts.signal } : {}),
  };
}

/** The simulated latency of a mock call (`NEXT_PUBLIC_MOCK_LATENCY_MS`, 0 in unit tests). */
export function mockDelay(): Promise<void> {
  return mockLatencyMs > 0 ? new Promise((r) => setTimeout(r, mockLatencyMs)) : Promise.resolve();
}
