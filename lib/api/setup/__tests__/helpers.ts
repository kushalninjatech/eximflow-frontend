import type { ApiError } from "@/lib/api/core/errors";

/** Await a promise that must fail and return its ApiError. */
export async function fails(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    return e as ApiError;
  }
  throw new Error("expected a failure");
}
