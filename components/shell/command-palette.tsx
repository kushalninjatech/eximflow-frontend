"use client";

import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconSearch } from "@/components/ui/icons";
import { automationNav, primaryNav, settingsNav } from "./nav";

interface PaletteCtx {
  open: () => void;
}

const Ctx = createContext<PaletteCtx>({ open: () => {} });

export function useCommandPalette() {
  return useContext(Ctx);
}

/** ⌘K: jump to a page, or send the text to Purser. */
export function CommandPaletteProvider({ children }: { children: ReactNode }) {
  const [isOpen, setOpen] = useState(false);
  const open = useCallback(() => setOpen(true), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <Ctx.Provider value={useMemo(() => ({ open }), [open])}>
      {children}
      {isOpen && <Palette onClose={() => setOpen(false)} />}
    </Ctx.Provider>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.focus(), []);

  const pages = [...primaryNav, ...automationNav, settingsNav];
  const matches = pages.filter((p) => p.label.toLowerCase().includes(q.trim().toLowerCase()));
  const items = [
    ...matches.map((p) => ({ key: p.href, label: p.label, hint: "Go to", run: () => router.push(p.href) })),
    ...(q.trim() ? [{ key: "ask", label: `Ask Purser: “${q.trim()}”`, hint: "AI", run: () => router.push(`/purser?q=${encodeURIComponent(q.trim())}`) }] : []),
  ];
  const run = (i: number) => {
    items[i]?.run();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center bg-ink/25 px-3 pt-[12vh]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Search or ask" className="w-full max-w-[560px] animate-up overflow-hidden rounded-panel border border-line bg-white shadow-lift" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line-soft px-4">
          <IconSearch size={16} className="text-ink-4" />
          <input
            ref={input}
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") setIdx((i) => Math.min(i + 1, items.length - 1));
              if (e.key === "ArrowUp") setIdx((i) => Math.max(i - 1, 0));
              if (e.key === "Enter") run(idx);
            }}
            placeholder="Search pages or ask Purser…"
            aria-label="Search pages or ask Purser"
            className="h-12 flex-1 border-0 bg-transparent text-[15px] outline-none"
          />
        </div>
        <ul role="listbox" className="m-0 max-h-[50vh] list-none overflow-auto p-1.5">
          {items.map((it, i) => (
            <li key={it.key} role="option" aria-selected={i === idx}>
              <button type="button" onMouseEnter={() => setIdx(i)} onClick={() => run(i)} className={cn("flex h-10 w-full items-center justify-between rounded-control px-3 text-left text-[13.5px]", i === idx ? "bg-canvas" : "")}>
                {it.label}
                <span className="text-[12px] text-ink-5">{it.hint}</span>
              </button>
            </li>
          ))}
          {items.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-ink-4">No matches</li>}
        </ul>
      </div>
    </div>
  );
}
