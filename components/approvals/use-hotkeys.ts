"use client";

import { useEffect, useRef } from "react";

/** "j", "k", "a", "e", or "mod+enter" (⌘ on macOS, Ctrl elsewhere). */
export type Hotkey = string;

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const type = (target as HTMLInputElement).type;
    return !["checkbox", "radio", "button", "submit", "reset", "range"].includes(type);
  }
  return false;
}

function matches(e: KeyboardEvent, key: Hotkey): boolean {
  const [mod, k] = key.startsWith("mod+") ? [true, key.slice(4)] : [false, key];
  const hasMod = e.metaKey || e.ctrlKey;
  if (mod !== hasMod || e.altKey) return false;
  return e.key.toLowerCase() === k;
}

/**
 * Screen-scoped keyboard shortcuts: active while the screen is mounted, ignored while typing
 * in a field or while a modal dialog is open.
 */
export function useHotkeys(map: Record<Hotkey, () => void>, enabled = true) {
  const ref = useRef(map);
  useEffect(() => {
    ref.current = map;
  });
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || isTyping(e.target)) return;
      if (document.querySelector("dialog[open], [aria-modal='true']")) return;
      const key = Object.keys(ref.current).find((k) => matches(e, k));
      if (!key) return;
      e.preventDefault();
      ref.current[key]();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [enabled]);
}
