/**
 * Tiny persisted external store for shell state (sidebar collapse, recents, preferences stand-in).
 * Reads and writes are wrapped: storage can be blocked (private mode, tests) and the shell must still work.
 */
import { useSyncExternalStore } from "react";

export interface Store<T> {
  get(): T;
  set(next: T | ((prev: T) => T)): void;
  subscribe(fn: () => void): () => void;
  use(): T;
  /** Re-read from storage (tests, another tab). */
  reload(): void;
  readonly initial: T;
}

export function createStore<T>(key: string, initial: T, opts: { merge?: (stored: unknown, initial: T) => T } = {}): Store<T> {
  const listeners = new Set<() => void>();
  let loaded = false;
  let value = initial;

  const read = (): T => {
    if (typeof window === "undefined") return initial;
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return initial;
      const parsed = JSON.parse(raw) as unknown;
      return opts.merge ? opts.merge(parsed, initial) : (parsed as T);
    } catch {
      return initial;
    }
  };

  const ensure = () => {
    if (!loaded && typeof window !== "undefined") {
      value = read();
      loaded = true;
    }
  };

  const store: Store<T> = {
    initial,
    get() {
      ensure();
      return value;
    },
    set(next) {
      ensure();
      value = typeof next === "function" ? (next as (p: T) => T)(value) : next;
      try {
        window.localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // storage blocked: keep the in-memory value
      }
      listeners.forEach((l) => l());
    },
    subscribe(fn) {
      listeners.add(fn);
      const onStorage = (e: StorageEvent) => {
        if (e.key === key) {
          value = read();
          fn();
        }
      };
      if (typeof window !== "undefined") window.addEventListener("storage", onStorage);
      return () => {
        listeners.delete(fn);
        if (typeof window !== "undefined") window.removeEventListener("storage", onStorage);
      };
    },
    use() {
      // eslint-disable-next-line react-hooks/rules-of-hooks
      return useSyncExternalStore(store.subscribe, store.get, () => initial);
    },
    reload() {
      value = read();
      loaded = true;
      listeners.forEach((l) => l());
    },
  };
  return store;
}

/** Shallow-merge a stored object over defaults, so new fields get their default after an upgrade. */
export function mergeObject<T extends object>(stored: unknown, initial: T): T {
  return stored && typeof stored === "object" && !Array.isArray(stored) ? { ...initial, ...(stored as Partial<T>) } : initial;
}
