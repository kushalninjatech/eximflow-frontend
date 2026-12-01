import { mockLatencyMs } from "./config";
import { ApiError } from "./errors";

/** Resolve with a deep copy after simulated latency, so callers can never mutate fixtures in place. */
export async function mockResponse<T>(value: T, latency = mockLatencyMs): Promise<T> {
  if (latency > 0) await new Promise((r) => setTimeout(r, latency));
  return structuredClone(value);
}

export function mockNotFound(what: string): never {
  throw new ApiError({ title: "Not found", status: 404, detail: `${what} was not found` });
}

/** ISO timestamp `ms` from now. Mock data is relative to the current time so clocks and countdowns stay live. */
export function fromNow(ms: number): string {
  return new Date(Date.now() + ms).toISOString();
}

export const MIN = 60_000;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;
