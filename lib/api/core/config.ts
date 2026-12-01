export type ApiMode = "mock" | "http";

export const apiMode: ApiMode = process.env.NEXT_PUBLIC_API_MODE === "http" ? "http" : "mock";
export const apiBaseUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";
export const mockLatencyMs = Number(process.env.NEXT_PUBLIC_MOCK_LATENCY_MS ?? 250);

/** Pick the adapter for the configured mode. Every domain module exports one interface with both. */
export function pickAdapter<T>(adapters: { mock: T; http: T }): T {
  return apiMode === "http" ? adapters.http : adapters.mock;
}
