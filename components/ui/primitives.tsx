import type { ComponentProps, ReactNode } from "react";
import type { Tone } from "@/lib/api/core/types";
import { cn } from "@/lib/cn";
import { toneDot, toneSoft, toneText } from "@/lib/tone";

/** Bordered card on the white panel. */
export function Card({ className, ...rest }: ComponentProps<"section">) {
  return <section className={cn("rounded-card border border-hairline bg-white", className)} {...rest} />;
}

/** Coloured dot + label, e.g. stage "At sea". */
export function StatusLabel({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-medium", toneText[tone], className)}>
      <span className={cn("size-[7px] shrink-0 rounded-full", toneDot[tone])} />
      {children}
    </span>
  );
}

export function Dot({ tone, className }: { tone: Tone; className?: string }) {
  return <span className={cn("inline-block size-2 shrink-0 rounded-full", toneDot[tone], className)} />;
}

/** Soft pill, e.g. severity "Blocking". */
export function Pill({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex items-center rounded-[10px] px-2 py-0.5 text-[11.5px] font-semibold", toneSoft[tone], className)}>{children}</span>;
}

/** Neutral tag, e.g. cargo class. */
export function Tag({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("rounded px-1.5 py-px text-[11.5px] text-ink-3 bg-canvas", className)}>{children}</span>;
}

export function Avatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span aria-hidden="true" className={cn("flex size-6 shrink-0 items-center justify-center rounded-full bg-control text-[10.5px] font-semibold text-ink-2", className)}>
      {initials}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="mono rounded border border-control px-1.5 text-[11px] text-ink-4">{children}</kbd>;
}

/** The AI gradient mark. AI content only. */
export function AiMark({ size = 16, className }: { size?: number; className?: string }) {
  return <span aria-hidden="true" className={cn("inline-block shrink-0 rounded-[5px] bg-gradient-to-br from-ai-cyan via-ai-blue to-ai-coral", className)} style={{ width: size, height: size }} />;
}

/** "AI" label next to the gradient mark: "Suggested by AI", "Read by AI". */
export function AiLabel({ children = "AI", className }: { children?: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[11.5px] font-medium text-ink-3", className)}>
      <AiMark size={12} className="rounded-[4px]" />
      {children}
    </span>
  );
}

/** Confidence as a plain percentage. Below 90% reads amber. */
export function Confidence({ value, className }: { value: number; className?: string }) {
  const pct = Math.round(value * 100);
  return <span className={cn("mono text-[12px]", pct < 90 ? "text-warn-ink" : "text-ink-4", className)}>{pct}% confident</span>;
}

/** POL → POD with voyage progress. */
export function RouteBar({ pol, pod, progress }: { pol: string; pod: string; progress: number }) {
  const pct = `${Math.round(progress * 100)}%`;
  const moving = progress > 0 && progress < 1;
  return (
    <span className="flex items-center gap-2" aria-label={`${pol} to ${pod}, ${Math.round(progress * 100)}% of voyage`}>
      <span className="mono text-[12px] text-ink-3">{pol}</span>
      <span className="relative h-0.5 flex-1 rounded-sm bg-[#ececE7]">
        <span className="absolute inset-y-0 left-0 rounded-sm bg-action" style={{ width: pct }} />
        <span
          className={cn("absolute top-1/2 -ml-1 size-[9px] -translate-y-1/2 rounded-full border-2 bg-white", moving ? "border-action animate-sail" : "border-ink-6")}
          style={{ left: pct }}
        />
      </span>
      <span className="mono text-[12px] text-ink-3">{pod}</span>
    </span>
  );
}

const PIP = ["bg-[#ececE7]", "bg-[#f59e0b]", "bg-ok", "bg-block"];

/** Document readiness pips: 0 not started · 1 awaited · 2 verified · 3 mismatch. */
export function DocPips({ pips, label }: { pips: (0 | 1 | 2 | 3)[]; label?: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className="flex gap-0.5" aria-hidden="true">
        {pips.map((p, i) => (
          <span key={i} className={cn("h-3.5 w-[5px] rounded-sm", PIP[p])} />
        ))}
      </span>
      {label && <span className="mono text-[12px] text-ink-3">{label}</span>}
    </span>
  );
}

/** Segmented control. Renders a tablist of buttons. */
export function Segmented<K extends string>({
  items,
  value,
  onChange,
  label,
  className,
}: {
  items: { key: K; label: ReactNode; count?: number }[];
  value: K;
  onChange: (k: K) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="tablist" aria-label={label} className={cn("flex flex-wrap gap-0.5 rounded-control bg-canvas p-[3px]", className)}>
      {items.map((it) => {
        const on = it.key === value;
        return (
          <button
            key={it.key}
            role="tab"
            type="button"
            aria-selected={on}
            onClick={() => onChange(it.key)}
            className={cn("press relative h-7 rounded-md px-2.5 text-[12.5px] font-medium max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-2", on ? "bg-white text-ink shadow-tab" : "text-ink-3 hover:text-ink")}
          >
            {it.label}
            {it.count !== undefined && <span className="ml-1 text-ink-5">{it.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("block animate-pulse rounded-md bg-canvas", className)} />;
}

export function EmptyState({ title, children, className }: { title: string; children?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-12 text-center", className)}>
      <div className="text-[14px] font-medium">{title}</div>
      {children && <div className="max-w-sm text-[13px] text-ink-4">{children}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const msg = error instanceof Error ? error.message : "Something went wrong";
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
      <div className="text-[14px] font-medium">Couldn’t load this</div>
      <div className="text-[13px] text-ink-4">{msg}</div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="press h-8 rounded-control border border-control bg-white px-3 text-[13px] text-ink-2">
          Try again
        </button>
      )}
    </div>
  );
}

/** Ring gauge, e.g. "84% of documents ready". */
export function Ring({ pct, label, size = 76 }: { pct: number; label: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" role="img" aria-label={label}>
      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#f0f0ec" strokeWidth="3.2" />
      <circle cx="18" cy="18" r="15.9" fill="none" stroke="#1673c8" strokeWidth="3.2" strokeDasharray={`${pct} 100`} strokeLinecap="round" transform="rotate(-90 18 18)" />
      <text x="18" y="21" textAnchor="middle" fontSize="9" fontWeight="600" fill="#1f2a3a" fontFamily="var(--font-geist)">
        {pct}%
      </text>
    </svg>
  );
}
