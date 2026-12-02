/**
 * One interface, two adapters: pick the mock or http implementation at call time, so tests and the
 * dev catalogue can flip `setApiMode()` without reloading modules.
 */
import { getApiMode } from "@/lib/api/core/config";
import { mockResponse } from "@/lib/api/core/mock";

export function switchable<T extends object>(adapters: { mock: T; http: T }): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const impl = getApiMode() === "http" ? adapters.http : adapters.mock;
      return impl[prop as keyof T];
    },
  });
}

/**
 * Run a mock operation like the API would: simulated latency first, then the handler (so its
 * errors arrive asynchronously), then a deep copy of the result.
 */
export async function mocked<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}
