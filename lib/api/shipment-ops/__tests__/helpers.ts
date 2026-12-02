import { expect } from "vitest";
import { ApiError } from "@/lib/api/core/errors";

/** Await a rejection and return the ApiError (fails the test if it resolves or throws something else). */
export async function apiError(p: Promise<unknown>): Promise<ApiError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(ApiError);
    return e as ApiError;
  }
  throw new Error("expected the call to fail");
}
