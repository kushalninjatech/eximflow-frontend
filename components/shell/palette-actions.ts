"use client";

/**
 * Actions offered by the ⌘K palette. The shell registers its own; modules add theirs while mounted:
 *
 *   usePaletteAction({ id: "new-quotation", label: t("actions.newQuotation"), keywords: "create quote", run: () => router.push(…) });
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import type { ShellIconName } from "./nav-icons";

export interface PaletteAction {
  id: string;
  label: string;
  /** Extra words that should find it. */
  keywords?: string;
  icon?: ShellIconName;
  /** Shortcut shown on the right ("mod+j"). */
  keys?: string;
  /** AI actions are hidden when the AI layer is off. */
  ai?: boolean;
  run: () => void;
}

let actions: PaletteAction[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function registerPaletteAction(a: PaletteAction): () => void {
  actions = [...actions.filter((x) => x.id !== a.id), a];
  emit();
  return () => {
    actions = actions.filter((x) => x !== a);
    emit();
  };
}

export function usePaletteActions(): PaletteAction[] {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => actions,
    () => actions,
  );
}

export function usePaletteAction(a: PaletteAction | null): void {
  const run = useRef(a?.run);
  useEffect(() => {
    run.current = a?.run;
  });
  const { id, label, keywords, icon, keys, ai } = a ?? {};
  useEffect(() => {
    if (!id || !label) return;
    return registerPaletteAction({ id, label, keywords, icon, keys, ai, run: () => run.current?.() });
  }, [id, label, keywords, icon, keys, ai]);
}

/** Case-insensitive fuzzy-ish score: prefix > word start > substring > in-order letters. 0 = no match. */
export function score(text: string, query: string): number {
  const t = text.toLowerCase();
  const q = query.trim().toLowerCase();
  if (!q) return 1;
  if (t.startsWith(q)) return 4;
  if (t.split(/[\s›·/-]+/).some((w) => w.startsWith(q))) return 3;
  if (t.includes(q)) return 2;
  let i = 0;
  for (const ch of t) if (ch === q[i]) i++;
  return i === q.length && q.length >= 3 ? 1 : 0;
}
