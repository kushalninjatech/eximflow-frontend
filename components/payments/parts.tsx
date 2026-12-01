"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AgeingBucket } from "@/lib/api/payments/legacy";
import { cn } from "@/lib/cn";

/** Visual language per ageing bucket. Colour = meaning: green on time, amber late, red very late. */
export const BUCKET_VIS: Record<AgeingBucket, { bar: string; swatch: string; ring: string; pct: number; text: string; priority: "none" | "high" | "urgent" }> = {
  not_due: { bar: "bg-action", swatch: "bg-action", ring: "var(--color-ok)", pct: 25, text: "text-ok", priority: "none" },
  overdue_1_30: { bar: "bg-[#f59e0b]", swatch: "bg-[#f59e0b]", ring: "var(--color-warn)", pct: 50, text: "text-warn", priority: "high" },
  overdue_31_60: { bar: "bg-block", swatch: "bg-block", ring: "var(--color-block)", pct: 75, text: "text-block", priority: "urgent" },
  overdue_60_plus: { bar: "bg-block-ink", swatch: "bg-block-ink", ring: "var(--color-block-ink)", pct: 100, text: "text-block-ink", priority: "urgent" },
};

/** Small ring filled by a conic gradient, e.g. how far an invoice has aged. */
export function StatusCircle({ color, pct, className }: { color: string; pct: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-3.5 shrink-0 rounded-full border-[1.5px] border-solid shadow-[inset_0_0_0_2px_#fff]", className)}
      style={{ borderColor: color, background: `conic-gradient(${color} ${pct}%, transparent 0)` }}
    />
  );
}

const PRIORITY_LABEL = { none: "No priority", high: "High priority", urgent: "Urgent" } as const;

export function PriorityIcon({ level }: { level: "none" | "high" | "urgent" }) {
  return (
    <span role="img" aria-label={PRIORITY_LABEL[level]} className="inline-flex size-4 shrink-0 items-end justify-center gap-0.5">
      {level === "urgent" ? (
        <span className="inline-flex size-3.5 items-center justify-center rounded bg-warn text-[10px] font-bold text-white">!</span>
      ) : (
        <>
          <span className={cn("h-1.5 w-[3px] rounded-[1px]", level === "high" ? "bg-ink-2" : "bg-ink-6")} />
          <span className={cn("h-[9px] w-[3px] rounded-[1px]", level === "high" ? "bg-ink-2" : "bg-ink-6")} />
          <span className="h-3 w-[3px] rounded-[1px] bg-ink-6" />
        </>
      )}
    </span>
  );
}

export function Chip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-control bg-white px-[9px] text-[12px] text-ink-2", className)}>
      {children}
    </span>
  );
}

/** Popover anchored to a toolbar button: closes on outside click and Escape. */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

/** Inline segmented choice inside a popover (aria-pressed buttons). */
export function SegChoice<K extends string>({ items, value, onChange, label }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex gap-0.5 rounded-control bg-canvas p-[3px]">
      {items.map((it) => {
        const on = it.key === value;
        return (
          <button
            key={it.key}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(it.key)}
            className={cn("h-7 flex-1 rounded-md text-[12.5px] max-shell:h-11", on ? "bg-white font-semibold text-ink shadow-tab" : "text-ink-3 hover:text-ink")}
          >
            {it.label}
          </button>
        );
      })}
    </div>
  );
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn("relative h-5 w-[34px] shrink-0 rounded-[10px] transition-colors", checked ? "bg-action" : "bg-ink-6")}
    >
      <span className={cn("absolute left-0.5 top-0.5 size-4 rounded-full bg-white transition-transform", checked && "translate-x-[14px]")} />
    </button>
  );
}

export const fieldClass =
  "h-9 w-full rounded-control border border-control bg-white px-2.5 text-[13.5px] text-ink outline-none focus:border-action max-shell:h-11";
