"use client";

import { useRef, type KeyboardEvent, type SVGProps } from "react";
import { LEVELS, LEVEL_LABEL, type AutomationStatus, type AutonomyLevel } from "@/lib/api/automations/legacy";
import type { Tone } from "@/lib/api/core/types";
import { cn } from "@/lib/cn";
import { toneDot, toneInk } from "@/lib/tone";

export function IconLock({ size = 14, ...rest }: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...rest}>
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

const STATUS: Record<AutomationStatus, { label: string; tone: Tone }> = {
  running: { label: "Running", tone: "ok" },
  idle: { label: "Idle", tone: "neutral" },
  waiting: { label: "Waiting on you", tone: "warn" },
  paused: { label: "Paused", tone: "neutral" },
};

export function AutomationStatusLabel({ status }: { status: AutomationStatus }) {
  const s = STATUS[status];
  return (
    <span className={cn("flex items-center gap-1.5 whitespace-nowrap text-[12px]", toneInk[s.tone])}>
      <span className={cn("size-1.5 rounded-full", status === "paused" ? "bg-ink-5" : toneDot[s.tone])} aria-hidden="true" />
      {s.label}
    </span>
  );
}

/** "Always ask / Ask if unsure / Act, then tell me" as a radiogroup with arrow-key support. */
export function LevelPicker({ value, onChange, label, disabled }: { value: AutonomyLevel; onChange: (l: AutonomyLevel) => void; label: string; disabled?: boolean }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const j = (i + step + LEVELS.length) % LEVELS.length;
    refs.current[j]?.focus();
    onChange(LEVELS[j]);
  };
  return (
    <div role="radiogroup" aria-label={label} className="flex gap-0.5 rounded-control bg-canvas p-[3px]">
      {LEVELS.map((l, i) => {
        const on = l === value;
        return (
          <button
            key={l}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={disabled}
            onClick={() => !on && onChange(l)}
            onKeyDown={(e) => onKey(e, i)}
            className={cn(
              "press min-h-11 flex-1 rounded-md px-1 text-[12.5px] font-medium leading-tight md:min-h-[30px]",
              on ? "bg-white text-ink shadow-tab" : "text-ink-3 hover:text-ink",
            )}
          >
            {LEVEL_LABEL[l]}
          </button>
        );
      })}
    </div>
  );
}

export function pct(n: number | null, decimals = 0): string {
  return n === null ? "—" : `${(n * 100).toFixed(decimals)}%`;
}
