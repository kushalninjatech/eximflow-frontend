"use client";

import { useId, useState } from "react";
import { cn } from "@/lib/cn";

/**
 * 12-point trend line for stat tiles: de-emphasis hue for the history, accent for the current point.
 * Hover shows the value at the nearest point. Decorative when `label` is not given.
 */
export function Sparkline({ data, width = 96, height = 28, label, format = (v) => String(v), className, area = true }: { data: number[]; width?: number; height?: number; label?: string; format?: (v: number) => string; className?: string; area?: boolean }) {
  const id = useId().replace(/:/g, "");
  const [hover, setHover] = useState<number | null>(null);
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const pad = 3;
  const x = (i: number) => pad + (i * (width - pad * 2)) / (data.length - 1);
  const y = (v: number) => (max === min ? height / 2 : pad + (1 - (v - min) / (max - min)) * (height - pad * 2));
  const d = data.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join("");
  const last = data.length - 1;
  const at = hover ?? last;
  return (
    <span className={cn("relative inline-flex", className)}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role={label ? "img" : undefined}
        aria-label={label ? `${label}: ${data.map(format).join(", ")}` : undefined}
        aria-hidden={label ? undefined : true}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const i = Math.round(((e.clientX - r.left) / r.width) * last);
          setHover(Math.max(0, Math.min(last, i)));
        }}
        onMouseLeave={() => setHover(null)}
        className="overflow-visible"
      >
        {area && (
          <>
            <defs>
              <linearGradient id={`sp-${id}`} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--color-action)" stopOpacity="0.14" />
                <stop offset="1" stopColor="var(--color-action)" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={`${d}L${x(last)},${height}L${x(0)},${height}Z`} fill={`url(#sp-${id})`} />
          </>
        )}
        <path d={d} fill="none" stroke="var(--color-ink-5)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        <path d={`M${x(last - 1)},${y(data[last - 1])}L${x(last)},${y(data[last])}`} fill="none" stroke="var(--color-action)" strokeWidth="2" strokeLinecap="round" />
        <circle cx={x(at)} cy={y(data[at])} r="3" fill="var(--color-action)" stroke="var(--color-panel)" strokeWidth="2" />
      </svg>
      {hover !== null && (
        <span className="pointer-events-none absolute -top-6 z-10 -translate-x-1/2 whitespace-nowrap rounded bg-navy-ink px-1.5 py-0.5 text-[11px] tabular-nums text-white" style={{ left: x(hover) }}>
          {format(data[hover])}
        </span>
      )}
    </span>
  );
}
