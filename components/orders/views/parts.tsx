import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/** State glyph: a ring filled to `pct` in `color` (CSS colour, e.g. a token var). Dashed = not started. */
export interface Glyph {
  color: string;
  pct: number;
  dashed?: boolean;
}

export function StateIcon({ glyph, label, className }: { glyph: Glyph; label?: string; className?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("inline-block size-3.5 shrink-0 rounded-full border-[1.5px] shadow-[inset_0_0_0_2px_#fff]", glyph.dashed ? "border-dashed" : "border-solid", className)}
      style={{ borderColor: glyph.color, background: `conic-gradient(${glyph.color} ${glyph.pct}%, transparent 0)` }}
    />
  );
}

export type PriorityLevel = "urgent" | "high" | "medium" | "low" | "none";

const PRIORITY: Record<PriorityLevel, { label: string; bars: [boolean, boolean, boolean] }> = {
  urgent: { label: "Urgent", bars: [true, true, true] },
  high: { label: "High priority", bars: [true, true, true] },
  medium: { label: "Medium priority", bars: [true, true, false] },
  low: { label: "Low priority", bars: [true, false, false] },
  none: { label: "No priority", bars: [false, false, false] },
};

export function PriorityGlyph({ priority }: { priority: PriorityLevel }) {
  const p = PRIORITY[priority];
  if (priority === "urgent") {
    return (
      <span role="img" aria-label={p.label} className="inline-flex size-4 shrink-0 items-center justify-center">
        <span className="flex size-3.5 items-center justify-center rounded bg-[#F97316] text-[10px] font-bold text-white">!</span>
      </span>
    );
  }
  return (
    <span role="img" aria-label={p.label} className="inline-flex size-4 shrink-0 items-end justify-center gap-0.5">
      {["h-1.5", "h-[9px]", "h-3"].map((h, i) => (
        <span key={h} className={cn("w-[3px] rounded-[1px]", h, p.bars[i] ? "bg-ink-2" : "bg-ink-6")} />
      ))}
    </span>
  );
}

/** Rounded chip with an optional coloured dot (colour carries meaning: status tone, AI, channel). */
export function Chip({ children, dot, className }: { children: ReactNode; dot?: string; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-control bg-white px-[9px] text-[12px] text-ink-2", className)}>
      {dot && <span aria-hidden="true" className="size-[7px] shrink-0 rounded-full" style={{ background: dot }} />}
      {children}
    </span>
  );
}

const AVATAR = [
  "bg-[#E0E7FF] text-[#3730A3]",
  "bg-[#DCFCE7] text-[#166534]",
  "bg-[#FEF3C7] text-[#92400E]",
  "bg-[#FCE7F3] text-[#9D174D]",
  "bg-[#E0F2FE] text-[#075985]",
  "bg-[#F3E8FF] text-[#6B21A8]",
];

export function initialsOf(name: string): string {
  return name
    .split(/[ .·&]+/)
    .filter((w) => /^[A-Z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
}

function hash(s: string): number {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

/** Small coloured initials circle for a company; colour is derived from the name. */
export function NameAvatar({ name, className }: { name: string; className?: string }) {
  return (
    <span title={name} aria-hidden="true" className={cn("inline-flex size-[22px] shrink-0 items-center justify-center rounded-full text-[9.5px] font-semibold tracking-normal", AVATAR[hash(name) % AVATAR.length], className)}>
      {initialsOf(name)}
    </span>
  );
}

/** Token colours for glyphs and dots, as CSS values. */
export const C = {
  ink5: "var(--color-ink-5)",
  ink3: "var(--color-ink-3)",
  ink4: "var(--color-ink-4)",
  warn: "var(--color-warn)",
  ok: "var(--color-ok)",
  okInk: "var(--color-ok-ink)",
  action: "var(--color-action)",
  aiCyan: "var(--color-ai-cyan)",
  warnInk: "var(--color-warn-ink)",
  block: "var(--color-block)",
} as const;
