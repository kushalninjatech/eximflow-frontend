import { QueryClient } from "@tanstack/react-query";
import { ApiError, isRetryable } from "./errors";

/**
 * The app's QueryClient defaults (one per browser tab, made in app/providers.tsx).
 * - Lists stay fresh for 15 s; live updates (SSE) invalidate sooner, so focus refetch is off.
 * - Only transient failures retry (network, 5xx, 429), twice, with backoff; a 4xx is an answer, not a blip.
 * - Mutations never retry on their own: creates carry an Idempotency-Key so the person can retry safely.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
        retry: (count, err) => (err instanceof ApiError ? isRetryable(err) && count < 2 : count < 1),
        retryDelay: (attempt) => Math.min(800 * 2 ** attempt, 8_000),
      },
      mutations: { retry: false },
    },
  });
}
