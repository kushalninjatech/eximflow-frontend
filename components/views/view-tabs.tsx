"use client";

import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";

/** Every list page offers the same views, in this order (Map only where records have a route). */
export type ViewKey = "list" | "split" | "board" | "timeline" | "calendar" | "map";

const svg = (d: ReactNode) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);

export const VIEW_META: Record<ViewKey, { label: string; icon: ReactNode }> = {
  list: { label: "List", icon: svg(<path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01" />) },
  split: { label: "Split", icon: svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><path d="M10 4v16" /></>) },
  board: { label: "Board", icon: svg(<><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></>) },
  timeline: { label: "Timeline", icon: svg(<path d="M3 6h9M7 12h12M5 18h8" />) },
  calendar: { label: "Calendar", icon: svg(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>) },
  map: { label: "Map", icon: svg(<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14" />) },
};

/**
 * Pill tabs for switching a page's view. Arrow keys move between them.
 * `labels` overrides the default names (ListPage passes translated ones, and "Table" for `list`).
 */
export function ViewTabs({
  views,
  value,
  onChange,
  label = "View",
  labels,
}: {
  views: ViewKey[];
  value: ViewKey;
  onChange: (v: ViewKey) => void;
  label?: string;
  labels?: Partial<Record<ViewKey, string>>;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const next = (i + d + views.length) % views.length;
    onChange(views[next]);
    refs.current[next]?.focus();
  };
  return (
    <div role="tablist" aria-label={label} className="flex flex-wrap items-center gap-1.5 max-md:flex-nowrap">
      {views.map((v, i) => {
        const on = v === value;
        return (
          <button
            key={v}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(v)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "press relative inline-flex h-[30px] shrink-0 items-center gap-1.5 rounded-full border border-control px-3 text-[13px] transition-colors max-shell:h-11 max-shell:px-4 pointer-coarse:h-11",
              on ? "bg-line-soft font-semibold text-ink" : "bg-panel text-ink-3 hover:bg-subtle max-md:w-11 max-md:justify-center max-md:px-0",
            )}
          >
            <span className={on ? "text-ink" : "text-ink-4"}>{VIEW_META[v].icon}</span>
            {/* Phones show only the icon for views that aren't selected, so every view fits on one row. */}
            <span className={cn(!on && "max-md:sr-only")}>{labels?.[v] ?? VIEW_META[v].label}</span>
          </button>
        );
      })}
    </div>
  );
}
