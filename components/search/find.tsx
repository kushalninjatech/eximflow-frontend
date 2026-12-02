"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/cn";
import { IconClose, IconSearch } from "@/components/ui/icons";
import { useT } from "@/lib/i18n";

/**
 * ⌘F / Ctrl+F inside the app.
 * - A page with its own search field (`SearchField`, or `usePageSearch`) gets that field focused and selected.
 * - Any other page gets a find bar that highlights matches in the page and steps through them.
 * Pressing the shortcut again while the field is already focused falls through to the browser's own find.
 */

interface Target {
  ref: RefObject<HTMLInputElement | null>;
}
const FindContext = createContext<{ register: (t: Target) => () => void }>({ register: () => () => {} });

export function isFindShortcut(e: KeyboardEvent) {
  return (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "f";
}

export function FindProvider({ children }: { children: ReactNode }) {
  const targets = useRef<Target[]>([]);
  const [barOpen, setBarOpen] = useState(false);
  const [barFocus, setBarFocus] = useState(0);

  const register = useCallback((t: Target) => {
    targets.current.push(t);
    return () => {
      targets.current = targets.current.filter((x) => x !== t);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isFindShortcut(e)) return;
      // Inside an open dialog the page behind it isn't what the person is looking at.
      if (document.querySelector("dialog[open]")) return;
      const field = [...targets.current].reverse().map((t) => t.ref.current).find((el) => el && el.isConnected && el.offsetParent !== null);
      if (field) {
        if (document.activeElement === field) return;
        e.preventDefault();
        field.focus();
        field.select();
        return;
      }
      const bar = document.getElementById("find-bar-input");
      if (bar && document.activeElement === bar) return;
      e.preventDefault();
      setBarOpen(true);
      setBarFocus((n) => n + 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <FindContext.Provider value={{ register }}>
      {children}
      {barOpen && <FindBar focusSignal={barFocus} onClose={() => setBarOpen(false)} />}
    </FindContext.Provider>
  );
}

/** Make ⌘F / Ctrl+F focus this input while it is on screen. */
export function usePageSearch(ref: RefObject<HTMLInputElement | null>) {
  const { register } = useContext(FindContext);
  useEffect(() => register({ ref }), [register, ref]);
}

const noSubscribe = () => () => {};
function useShortcutHint() {
  return useSyncExternalStore(
    noSubscribe,
    () => (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? "⌘F" : "Ctrl F"),
    () => "",
  );
}

/** The search box every list page puts in its toolbar. ⌘F / Ctrl+F jumps here; Esc clears it. */
export function SearchField({
  value,
  onChange,
  placeholder,
  label,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  const t = useT("ui");
  const ref = useRef<HTMLInputElement>(null);
  usePageSearch(ref);
  const hint = useShortcutHint();
  return (
    <div className={cn("relative flex items-center", className)}>
      <IconSearch size={14} className="pointer-events-none absolute start-2.5 text-ink-4" />
      <input
        ref={ref}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            if (value) onChange("");
            else ref.current?.blur();
          }
        }}
        aria-label={label ?? t("find.search")}
        placeholder={placeholder ?? t("find.search")}
        className="h-[30px] w-full rounded-control border border-control bg-white ps-8 pe-14 text-[13px] text-ink outline-none transition-colors placeholder:text-ink-5 focus:border-action max-shell:h-11 pointer-coarse:h-11 [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button type="button" onClick={() => { onChange(""); ref.current?.focus(); }} aria-label={t("find.clear")} className="absolute end-1 flex size-7 items-center justify-center rounded-md text-ink-4 hover:bg-canvas hover:text-ink max-shell:size-10">
          <IconClose size={13} />
        </button>
      ) : (
        hint && (
          <kbd className="pointer-events-none absolute end-2 rounded border border-line bg-subtle px-1.5 font-sans text-[10.5px] text-ink-4 max-md:hidden" aria-hidden="true">
            {hint}
          </kbd>
        )
      )}
    </div>
  );
}

// ---------- find bar ----------

const supportsHighlights = () => typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

function findRanges(root: Element, query: string): Range[] {
  const q = query.toLowerCase();
  const out: Range[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const el = node.parentElement;
      if (!el || el.closest("script, style, [data-find-ignore], [aria-hidden='true']")) return NodeFilter.FILTER_REJECT;
      if (el.checkVisibility && !el.checkVisibility()) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.nodeValue ?? "").toLowerCase();
    for (let i = text.indexOf(q); i !== -1; i = text.indexOf(q, i + q.length)) {
      const r = document.createRange();
      r.setStart(n, i);
      r.setEnd(n, i + q.length);
      out.push(r);
    }
  }
  return out;
}

function FindBar({ focusSignal, onClose }: { focusSignal: number; onClose: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [ranges, setRanges] = useState<Range[]>([]);
  const [current, setCurrent] = useState(0);
  const t = useT("ui");
  const statusId = useId();

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.select();
  }, [focusSignal]);

  // Search now, and again whenever the page changes underneath (data loading, tabs switching).
  useEffect(() => {
    const root = document.querySelector("main") ?? document.body;
    let t = 0;
    const run = () => {
      const next = query.trim().length ? findRanges(root, query.trim()) : [];
      setRanges(next);
      setCurrent((c) => (c < next.length ? c : 0));
    };
    t = window.setTimeout(run, 80);
    const mo = new MutationObserver(() => {
      clearTimeout(t);
      t = window.setTimeout(run, 200);
    });
    mo.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      clearTimeout(t);
      mo.disconnect();
    };
  }, [query]);

  useEffect(() => {
    const cur = ranges[current];
    if (supportsHighlights()) {
      CSS.highlights.set("find", new Highlight(...ranges));
      if (cur) CSS.highlights.set("find-current", new Highlight(cur));
      else CSS.highlights.delete("find-current");
    }
    cur?.startContainer.parentElement?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [ranges, current]);

  useEffect(
    () => () => {
      if (supportsHighlights()) {
        CSS.highlights.delete("find");
        CSS.highlights.delete("find-current");
      }
    },
    [],
  );

  const step = (d: number) => ranges.length && setCurrent((c) => (c + d + ranges.length) % ranges.length);
  const status = !query.trim() ? "" : ranges.length ? t("find.position", { current: current + 1, total: ranges.length }) : t("find.none");

  return (
    <div role="search" aria-label={t("find.bar")} data-find-ignore className="fixed end-3 top-3 z-[95] flex animate-up items-center gap-1 rounded-card border border-control bg-white p-1.5 shadow-lift [animation-duration:0.18s] max-md:inset-x-3">
      <IconSearch size={14} className="ms-1.5 shrink-0 text-ink-4" />
      <input
        id="find-bar-input"
        ref={inputRef}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            step(e.shiftKey ? -1 : 1);
          } else if (e.key === "Escape") {
            e.preventDefault();
            onClose();
          }
        }}
        aria-label={t("find.bar")}
        aria-describedby={statusId}
        placeholder={t("find.bar")}
        className="h-8 min-w-0 flex-1 border-0 bg-transparent px-1.5 text-[13px] text-ink outline-none placeholder:text-ink-5 md:w-[220px]"
      />
      <span id={statusId} aria-live="polite" className="mono shrink-0 px-1 text-[11.5px] text-ink-4">
        {status}
      </span>
      <button type="button" onClick={() => step(-1)} disabled={!ranges.length} aria-label={t("find.previous")} className="flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-canvas disabled:opacity-40 max-md:size-11 pointer-coarse:size-11">
        ↑
      </button>
      <button type="button" onClick={() => step(1)} disabled={!ranges.length} aria-label={t("find.next")} className="flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-canvas disabled:opacity-40 max-md:size-11 pointer-coarse:size-11">
        ↓
      </button>
      <button type="button" onClick={onClose} aria-label={t("find.close")} className="flex size-8 items-center justify-center rounded-md text-ink-3 hover:bg-canvas max-md:size-11 pointer-coarse:size-11">
        <IconClose size={13} />
      </button>
    </div>
  );
}
