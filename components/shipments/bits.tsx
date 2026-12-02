"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { RISK_META, STAGE_META, type ShipmentRisk, type ShipmentStage, type ShipmentSummary } from "@/lib/api/shipments/legacy";
import type { Tone } from "@/lib/api/core/types";
import { cn } from "@/lib/cn";
import { toneDot } from "@/lib/tone";

/** Stage glyph from the design: a ring filled like a pie by how far the stage is. Colours come from data. */
export function StageIcon({ stage, className }: { stage: ShipmentStage; className?: string }) {
  const m = STAGE_META[stage];
  return <ProgressGlyph color={m.color} pct={m.pct} dashed={m.dashed} label={m.label} className={className} />;
}

export function RiskIcon({ risk, className }: { risk: ShipmentRisk; className?: string }) {
  const m = RISK_META[risk];
  return <ProgressGlyph color={m.color} pct={m.pct} label={m.label} className={className} />;
}

export function ProgressGlyph({ color, pct, dashed, label, className }: { color: string; pct: number; dashed?: boolean; label?: string; className?: string }) {
  return (
    <span
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={cn("inline-block size-3.5 shrink-0 rounded-full shadow-[inset_0_0_0_2px_#fff]", className)}
      style={{ border: `1.5px ${dashed ? "dashed" : "solid"} ${color}`, background: `conic-gradient(${color} ${pct}%, transparent 0)` }}
    />
  );
}

/** Priority from risk: blocking = urgent mark, watch = three bars, on track = faint bars. */
export function PriorityMark({ risk }: { risk: ShipmentRisk }) {
  const label = RISK_META[risk].label;
  if (risk === "blocking")
    return (
      <span role="img" aria-label={label} className="inline-flex size-4 shrink-0 items-center justify-center">
        <span className="inline-flex size-3.5 items-center justify-center rounded bg-block text-[10px] font-bold leading-none text-white">!</span>
      </span>
    );
  const on = risk === "watch" ? [true, true, true] : [false, false, false];
  return (
    <span role="img" aria-label={label} className="inline-flex size-4 shrink-0 items-end justify-center gap-0.5">
      {[6, 9, 12].map((h, i) => (
        <span key={h} className={cn("w-[3px] rounded-[1px]", on[i] ? "bg-ink-2" : "bg-ink-6")} style={{ height: h }} />
      ))}
    </span>
  );
}

const AVATAR = [
  "bg-[#e0e7ff] text-[#3730a3]",
  "bg-[#dcfce7] text-[#166534]",
  "bg-[#fef3c7] text-[#92400e]",
  "bg-[#fce7f3] text-[#9d174d]",
  "bg-[#e0f2fe] text-[#075985]",
  "bg-[#f3e8ff] text-[#6b21a8]",
];

function hash(s: string) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

export function PersonAvatar({ initials, name, className }: { initials: string; name: string; className?: string }) {
  return (
    <span title={name} className={cn("inline-flex size-[22px] shrink-0 items-center justify-center rounded-full text-[9.5px] font-semibold tracking-normal", AVATAR[hash(name) % AVATAR.length], className)}>
      <span aria-hidden="true">{initials}</span>
      <span className="sr-only">{name}</span>
    </span>
  );
}

export function Chip({ children, tone, className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1.5 whitespace-nowrap rounded-full border border-control bg-white px-[9px] text-[12px] text-ink-2", className)}>
      {tone && <span className={cn("size-[7px] rounded-full", toneDot[tone])} aria-hidden="true" />}
      {children}
    </span>
  );
}

export const riskText: Record<ShipmentRisk, string> = { blocking: "text-block", watch: "text-warn-ink", on_track: "text-ink" };
export const riskTone: Record<ShipmentRisk, Tone> = { blocking: "block", watch: "warn", on_track: "ok" };

/** "62% of voyage · Maersk Seago Pune 247W" style one-liner for board cards. */
export function tripLine(s: ShipmentSummary): string {
  const ship = [s.carrier, s.vessel].filter(Boolean).join(" ");
  if (s.stage === "at_sea") return `${Math.round(s.progress * 100)}% of voyage · ${ship}`;
  if (s.stage === "arrived") return `Arrived · ${ship}`;
  if (s.stage === "payment") return "Delivered";
  if (s.vessel) return `Not sailed · ${ship}`;
  if (s.carrier) return `Booking pending · ${s.carrier}`;
  return "Not booked yet";
}

/** Click-outside + Esc popover anchored under its trigger. */
export function Popover({
  open,
  onClose,
  label,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  label: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const el = ref.current;
      if (el && !el.contains(e.target as Node) && !(e.target as HTMLElement).closest?.("[data-popover-trigger]")) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={label}
      className={cn(
        "absolute z-40 flex animate-up flex-col gap-3.5 rounded-card border border-control bg-white p-3.5 shadow-[0_18px_44px_-14px_rgb(24_24_27/0.28)] [animation-duration:0.2s]",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Small segmented control used inside popovers (pressed buttons, not tabs). */
export function SegButtons<K extends string>({ items, value, onChange, label }: { items: { key: K; label: string }[]; value: K; onChange: (k: K) => void; label: string }) {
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
            className={cn("h-7 flex-1 rounded-md px-1.5 text-[12.5px]", on ? "bg-white font-semibold text-ink shadow-tab" : "text-ink-3 hover:text-ink")}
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
      className={cn(
        "relative h-5 w-[34px] shrink-0 rounded-[10px] transition-colors focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-action/30 max-md:after:absolute max-md:after:-inset-3 pointer-coarse:after:absolute pointer-coarse:after:-inset-3",
        checked ? "bg-action" : "bg-ink-6",
      )}
    >
      <span className={cn("absolute start-0.5 top-0.5 size-4 rounded-full bg-paper shadow-[0_1px_2px_rgb(0_0_0/0.25)] transition-transform", checked && "translate-x-3.5 rtl:-translate-x-3.5")} />
    </button>
  );
}
