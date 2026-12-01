"use client";

/**
 * Keyboard shortcut registry (SH-09). Anything can register a shortcut; the "?" dialog lists them all.
 *
 *   useShortcut({ id: "palette", keys: "mod+k", group: "general", label: t("shortcuts.palette"), run: open });
 *   useShortcut({ id: "go-shipments", keys: "g s", group: "navigation", label: "Go to Shipments", run });
 *
 * Keys: "mod" = ⌘ on Apple, Ctrl elsewhere. A space separates a two-key sequence ("g s"). Single keys without
 * a modifier never fire while typing in a field; `allowInInput` lets mod-combos through (⌘K from a search box).
 * Entries without `run` are listed only (shortcuts a screen handles itself, e.g. J/K on lists).
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import { useT } from "./i18n";

export type ShortcutGroup = "general" | "navigation" | "lists" | "records" | "approvals";

export interface Shortcut {
  id: string;
  keys: string;
  group: ShortcutGroup;
  label: string;
  run?: (e: KeyboardEvent) => void;
  allowInInput?: boolean;
  /** Hidden from the dialog (aliases). */
  hidden?: boolean;
}

let registry: Shortcut[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function registerShortcut(s: Shortcut): () => void {
  registry = [...registry.filter((x) => x.id !== s.id), s];
  emit();
  return () => {
    const before = registry.length;
    registry = registry.filter((x) => x !== s);
    if (registry.length !== before) emit();
  };
}

export function useShortcuts(): Shortcut[] {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => registry,
    () => registry,
  );
}

/** Register a shortcut while the component is mounted. `run` may change between renders. */
export function useShortcut(s: Shortcut | null): void {
  const runRef = useRef(s?.run);
  useEffect(() => {
    runRef.current = s?.run;
  });
  const id = s?.id;
  const keys = s?.keys;
  const label = s?.label;
  const group = s?.group;
  const hidden = s?.hidden;
  const allowInInput = s?.allowInInput;
  const listed = s ? !s.run : false;
  useEffect(() => {
    if (!id || !keys || !group || label === undefined) return;
    return registerShortcut({
      id,
      keys,
      group,
      label,
      hidden,
      allowInInput,
      run: listed ? undefined : (e) => runRef.current?.(e),
    });
  }, [id, keys, label, group, hidden, allowInInput, listed]);
}

export function isApple(): boolean {
  if (typeof navigator === "undefined") return true;
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
}

/** Display parts for a key string: "mod+shift+k" → ["⌘", "⇧", "K"]. */
export function keyParts(keys: string, apple = isApple()): string[][] {
  return keys.split(" ").map((step) =>
    step.split("+").map((k) => {
      switch (k) {
        case "mod":
          return apple ? "⌘" : "Ctrl";
        case "shift":
          return apple ? "⇧" : "Shift";
        case "alt":
          return apple ? "⌥" : "Alt";
        case "enter":
          return "↵";
        case "esc":
          return "Esc";
        case "up":
          return "↑";
        case "down":
          return "↓";
        case "\\":
          return "\\";
        default:
          return k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1);
      }
    }),
  );
}

function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable;
}

function matchesStep(step: string, e: KeyboardEvent): boolean {
  const parts = step.split("+");
  const key = parts[parts.length - 1];
  const mods = new Set(parts.slice(0, -1));
  const wantMod = mods.has("mod");
  const hasMod = e.metaKey || e.ctrlKey;
  if (wantMod !== hasMod) return false;
  if (mods.has("alt") !== e.altKey) return false;
  // "?" arrives as shift+/ on most layouts: compare the produced character and ignore shift for symbols.
  const ek = e.key.length === 1 ? e.key.toLowerCase() : e.key.toLowerCase();
  if (key.length === 1 && !/[a-z0-9]/.test(key)) return ek === key;
  if (mods.has("shift") !== e.shiftKey) return false;
  const map: Record<string, string> = { enter: "enter", esc: "escape", up: "arrowup", down: "arrowdown" };
  return ek === (map[key] ?? key);
}

/** One window listener drives every registered shortcut. Mounted once by the shell. */
export function useShortcutListener(): void {
  useEffect(() => {
    let pending: { first: string; at: number } | null = null;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const typing = isTyping(e.target);
      // Inside a modal, only the modal's own keys apply.
      const modal = document.querySelector("dialog[open], [role='dialog'][aria-modal='true']");
      for (const s of registry) {
        if (!s.run) continue;
        const steps = s.keys.split(" ");
        const hasMod = steps[0].includes("mod");
        if (typing && !(hasMod && s.allowInInput)) continue;
        if (modal && !hasMod) continue;
        if (steps.length === 2) {
          if (pending && Date.now() - pending.at < 1200 && pending.first === steps[0] && matchesStep(steps[1], e)) {
            e.preventDefault();
            pending = null;
            s.run(e);
            return;
          }
          continue;
        }
        if (matchesStep(steps[0], e)) {
          e.preventDefault();
          pending = null;
          s.run(e);
          return;
        }
      }
      // Remember a possible first step of a sequence ("g").
      if (!typing && !modal && !e.metaKey && !e.ctrlKey && !e.altKey && e.key.length === 1) {
        const k = e.key.toLowerCase();
        pending = registry.some((s) => s.run && s.keys.split(" ").length === 2 && s.keys.split(" ")[0] === k) ? { first: k, at: Date.now() } : null;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}

const noSubscribe = () => () => {};
/** Apple keyboard? Server render assumes yes (⌘), the client corrects after hydration. */
export function useIsApple(): boolean {
  return useSyncExternalStore(noSubscribe, isApple, () => true);
}

/** Renders a key combo as <kbd> chips. */
export function Keys({ keys, className }: { keys: string; className?: string }) {
  const apple = useIsApple();
  const t = useT("shell");
  return (
    <span className={["inline-flex items-center gap-1", className].filter(Boolean).join(" ")}>
      {keyParts(keys, apple).map((step, i) => (
        <span key={i} className="inline-flex items-center gap-0.5">
          {i > 0 && <span className="px-0.5 text-[11px] text-ink-5">{t("shortcuts.then")}</span>}
          {step.map((k) => (
            <kbd key={k} className="inline-flex h-5 min-w-5 items-center justify-center rounded-[5px] border border-line bg-subtle px-1 font-sans text-[11px] font-medium text-ink-3 shadow-[inset_0_-1px_0_var(--color-line)]">
              {k}
            </kbd>
          ))}
        </span>
      ))}
    </span>
  );
}
