/**
 * The bridge between the signed-in session (React) and the request layer (plain functions).
 * The active AuthProvider registers how to get a bearer token; `request()` asks for one per call
 * and reports a 401 back so the session can sign out and send the person to /sign-in.
 */
import type { Problem } from "@/lib/api/core/errors";

export type TokenSource = () => Promise<string | null>;

let source: TokenSource = async () => null;
const unauthenticated = new Set<(problem: Problem) => void>();

export function setTokenSource(fn: TokenSource): () => void {
  source = fn;
  return () => {
    if (source === fn) source = async () => null;
  };
}

export function getAccessToken(): Promise<string | null> {
  return source();
}

/** Subscribe to 401s from any API call. Returns an unsubscribe function. */
export function onUnauthenticated(fn: (problem: Problem) => void): () => void {
  unauthenticated.add(fn);
  return () => unauthenticated.delete(fn);
}

export function emitUnauthenticated(problem: Problem): void {
  for (const fn of unauthenticated) fn(problem);
}
