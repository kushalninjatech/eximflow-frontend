"use client";

/**
 * User-facing copy for API errors, from the catalogue (`common.errors.<kind>`). The server's own `detail` wins
 * when it is written for people (validation, has_dependents, archived…); generic kinds always use ours.
 *
 *   const errorText = useErrorText();
 *   toast(errorText(err), { tone: "block" });
 */
import { useCallback } from "react";
import { ApiError, displayDetail, isConflictError, type ErrorKind } from "@/lib/api/core/errors";
import { useT } from "./provider";
import type { T } from "./translator";

export function errorText(t: T<"common">, err: unknown): string {
  if (err instanceof ApiError) {
    const server = displayDetail(err);
    if (server) return server;
    return t(`errors.${err.kind}` as `errors.${ErrorKind}`);
  }
  if (err instanceof DOMException && err.name === "AbortError") return "";
  return t("errors.unknown");
}

/** A function from any thrown value to one sentence the person can act on. */
export function useErrorText(): (err: unknown) => string {
  const t = useT("common");
  return useCallback((err: unknown) => errorText(t, err), [t]);
}

/** Extra lines for support and conflicts: "Reference …", "Version 4 is the latest." */
export function useErrorMeta(): (err: unknown) => string[] {
  const t = useT("common");
  return useCallback(
    (err: unknown) => {
      if (!(err instanceof ApiError)) return [];
      const out: string[] = [];
      if (isConflictError(err) && err.serverVersion !== null) out.push(t("errors.conflictVersion", { version: err.serverVersion }));
      if (err.traceId) out.push(t("errors.reference", { traceId: err.traceId }));
      return out;
    },
    [t],
  );
}
