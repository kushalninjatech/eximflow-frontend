"use client";

/**
 * The shell's translator: core's `useT("shell")` (next-intl, messages/en/shell.json) with string keys, so
 * nav-driven keys (`nav.${id}`) don't need casts. tests/unit/shell/messages.test.ts checks every key exists.
 */
import { useMemo } from "react";
import { useT as useCoreT } from "@/lib/i18n";

export type ShellValues = Record<string, string | number | Date>;
export type ShellT = (key: string, values?: ShellValues) => string;

export function useT(ns: "shell" = "shell"): ShellT {
  const t = useCoreT(ns);
  return useMemo(() => {
    const fn = t as unknown as ShellT;
    return (key, values) => fn(key, values);
  }, [t]);
}
