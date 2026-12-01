"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/** `useMediaQuery("(max-width: 767px)")`. False on the server and in the first client render. */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      if (typeof window === "undefined" || !window.matchMedia) return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener("change", cb);
      return () => mql.removeEventListener("change", cb);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => (typeof window !== "undefined" && window.matchMedia ? window.matchMedia(query).matches : false),
    () => false,
  );
}

/** Phones (< 768 px): lists become cards, sheets go full screen. */
export function usePhone(): boolean {
  return useMediaQuery("(max-width: 767px)");
}

/**
 * Per-viewer convenience stored in localStorage (column widths, a collapsed rail). Never for state that must
 * persist or be shared. Reads and writes are wrapped: private windows and blocked storage just fall back.
 */
export function useLocalState<T>(key: string | null, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(initial);
  const loaded = useRef<string | null>(null);
  useEffect(() => {
    if (!key || loaded.current === key) return;
    loaded.current = key;
    try {
      const raw = window.localStorage.getItem(key);
      // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrate from storage after mount
      if (raw) setValue(JSON.parse(raw) as T);
    } catch {
      /* storage unavailable */
    }
  }, [key]);
  const set = useCallback(
    (v: T | ((p: T) => T)) => {
      setValue((prev) => {
        const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
        if (key)
          try {
            window.localStorage.setItem(key, JSON.stringify(next));
          } catch {
            /* storage unavailable */
          }
        return next;
      });
    },
    [key],
  );
  return [value, set];
}

/** True when a key event comes from a text field (shortcuts must not fire while typing). */
export function isTyping(e: { target: EventTarget | null }): boolean {
  const el = e.target as HTMLElement | null;
  if (!el || !el.closest) return false;
  return !!el.closest("input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, select, [contenteditable=''], [contenteditable=true]");
}

/** Debounced value. */
export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}
