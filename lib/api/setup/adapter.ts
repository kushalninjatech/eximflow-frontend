import { getApiMode } from "@/lib/api/core/config";

/**
 * Pick a domain's adapter at call time (not import time), so tests and the dev catalogue can switch the
 * mode with `setApiMode()` and every hook follows.
 *
 *   export const bankAccountsApi = byMode({ mock: bankAccountsMock, http: bankAccountsHttp });
 *   bankAccountsApi().list({ currency: "USD" });
 */
export function byMode<T>(adapters: { mock: T; http: T }): () => T {
  return () => (getApiMode() === "mock" ? adapters.mock : adapters.http);
}

/** Small lists (settings) load in one page; the server caps `limit` at 200. */
export const ALL = 200;
