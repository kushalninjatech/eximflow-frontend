"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useUiT } from "./i18n";

const MAC_KEYS: Record<string, string> = { mod: "⌘", cmd: "⌘", ctrl: "⌃", alt: "⌥", option: "⌥", shift: "⇧", enter: "↵", return: "↵", backspace: "⌫", escape: "Esc", esc: "Esc", tab: "⇥", up: "↑", down: "↓", left: "←", right: "→", space: "Space" };
const PC_KEYS: Record<string, string> = { mod: "Ctrl", cmd: "Ctrl", ctrl: "Ctrl", alt: "Alt", option: "Alt", shift: "Shift", enter: "Enter", return: "Enter", backspace: "Backspace", escape: "Esc", esc: "Esc", tab: "Tab", up: "↑", down: "↓", left: "←", right: "→", space: "Space" };

function subscribe() {
  return () => {};
}

/** True on Apple platforms (client only; the server renders the PC labels). */
export function useIsMac(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent),
    () => false,
  );
}

/** "mod+shift+k" → ["⌘", "⇧", "K"] on a Mac, ["Ctrl", "Shift", "K"] elsewhere. A space separates sequences ("g s"). */
export function shortcutParts(keys: string, mac: boolean): string[][] {
  const map = mac ? MAC_KEYS : PC_KEYS;
  return keys
    .trim()
    .split(/\s+/)
    .map((combo) => combo.split("+").map((k) => map[k.toLowerCase()] ?? (k.length === 1 ? k.toUpperCase() : k)));
}

/** Keyboard key cap(s). `keys="mod+k"` renders ⌘K on a Mac; children render as a single cap. */
export function Kbd({ keys, children, tone = "default", className }: { keys?: string; children?: ReactNode; tone?: "default" | "inverse"; className?: string }) {
  const mac = useIsMac();
  const t = useUiT();
  const cap = cn(
    "mono inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[5px] px-1 text-[11px] leading-none",
    tone === "inverse" ? "bg-on-ink/15 text-on-ink/85" : "border border-line bg-subtle text-ink-4 shadow-[inset_0_-1px_0_var(--color-line)]",
    className,
  );
  if (!keys) return <kbd className={cap}>{children}</kbd>;
  const seqs = shortcutParts(keys, mac);
  return (
    <span className="inline-flex items-center gap-1" aria-label={seqs.map((s) => s.join(" ")).join(t("kbd.then"))}>
      {seqs.map((combo, i) => (
        <span key={i} className="inline-flex items-center gap-0.5" aria-hidden="true">
          {combo.map((k, j) => (
            <kbd key={j} className={cap}>
              {k}
            </kbd>
          ))}
        </span>
      ))}
    </span>
  );
}

/** A label with its shortcut, for menus, tooltips and empty states: "Search  ⌘K". */
export function ShortcutHint({ label, keys, className }: { label: ReactNode; keys: string; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 text-[12.5px] text-ink-4", className)}>
      {label}
      <Kbd keys={keys} />
    </span>
  );
}
