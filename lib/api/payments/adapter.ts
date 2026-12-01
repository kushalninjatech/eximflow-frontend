/**
 * Shared plumbing for the money domains (payments, invoices, receipts, proceeds, incentives): one interface, two
 * adapters chosen at call time, and the backend's error shapes for the mock adapters.
 */
import { getApiMode } from "@/lib/api/core/config";
import { mockError, mockResponse } from "@/lib/api/core/mock";
import type { ApiError } from "@/lib/api/core/errors";
import { MONEY_COPY, fillCopy, type MoneyCopyKey } from "./copy";

/** Pick the mock or http implementation at call time (tests and the dev catalogue flip `setApiMode()`). */
export function switchable<T extends object>(adapters: { mock: T; http: T }): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const impl = getApiMode() === "http" ? adapters.http : adapters.mock;
      return impl[prop as keyof T];
    },
  });
}

/** Run a mock operation like the API: latency first, then the handler (errors arrive async), then a deep copy. */
export async function mocked<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}

/** The backend's copy for a money error code, with its parameters filled in. */
export function moneyCopy(key: MoneyCopyKey, params?: Record<string, string | number>): string {
  return fillCopy(MONEY_COPY[key], params);
}

/** 409 with the backend's code and copy (`details.code`). */
export function conflict(key: MoneyCopyKey, params?: Record<string, string | number>, extra?: Record<string, unknown>): ApiError {
  return mockError(409, moneyCopy(key, params), { code: key, ...extra }, "Conflict");
}

/** 422 with the backend's code and copy; `field` adds a validation issue so forms can place the message. */
export function unprocessable(key: MoneyCopyKey, params?: Record<string, string | number>, field?: string): ApiError {
  const detail = moneyCopy(key, params);
  const err = mockError(422, detail, { code: key }, "Unprocessable");
  if (field) err.problem.errors = [{ loc: ["body", ...field.split(".")], msg: detail, type: key }];
  return err;
}

export function notFound(key: MoneyCopyKey): ApiError {
  return mockError(404, moneyCopy(key), { code: key }, "Not found");
}

export function forbidden(permission: string): ApiError {
  return mockError(403, `Your role doesn't allow this (needs ${permission}).`, { code: "forbidden", permission }, "Forbidden");
}

/** Read an uploaded file as text (Blob.text where available, FileReader otherwise). */
export async function fileText(file: Blob): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ""));
    r.onerror = () => reject(r.error);
    r.readAsText(file);
  });
}
