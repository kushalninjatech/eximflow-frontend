/**
 * Small helpers shared by the AI-layer domains (approvals, automations, autonomy, desks, ai-runs, memory).
 */
import { getApiMode } from "@/lib/api/core/config";
import { mockResponse } from "@/lib/api/core/mock";

/** Run a synchronous mock-state call after the simulated latency; errors surface as a rejected promise. */
export async function runMock<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}

type AnyMethod = (...args: unknown[]) => unknown;

/**
 * An adapter whose every method delegates to http or mock, chosen per call from `getApiMode()`, so tests and the
 * dev catalogue can switch with `setApiMode`.
 */
export function modeSwitch<T extends object>(mock: T, http: T): T {
  return Object.fromEntries(
    Object.keys(mock).map((name) => [name, (...args: unknown[]) => ((getApiMode() === "http" ? http : mock)[name as keyof T] as AnyMethod)(...args)]),
  ) as T;
}

/** Per-call options every adapter method accepts. */
export interface CallOpts {
  signal?: AbortSignal;
}
export interface PageOpts extends CallOpts {
  cursor?: string | null;
  limit?: number;
}
export interface WriteOpts {
  idempotencyKey?: string;
  ifMatch?: string;
}
