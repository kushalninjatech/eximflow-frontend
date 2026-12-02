import { getApiMode } from "@/lib/api/core/config";

type Fn = (...args: never[]) => unknown;

/**
 * One interface, two adapters, chosen per call (not at import), so `setApiMode()` in tests and the dev catalogue
 * switches every method: `export const api = byMode({ http, mock })`.
 */
export function byMode<T extends Record<keyof T, Fn>>(adapters: { http: T; mock: T }): T {
  const out = {} as Record<keyof T, Fn>;
  for (const key of Object.keys(adapters.mock) as (keyof T)[]) {
    out[key] = ((...args: never[]) => (getApiMode() === "http" ? adapters.http : adapters.mock)[key](...args)) as Fn;
  }
  return out as T;
}
