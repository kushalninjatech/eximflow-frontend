"use client";

import Link from "next/link";
import { useState } from "react";
import { PORTS, type MapVessel, type ShipmentMap } from "@/lib/api/shipments/legacy";
import { formatDuration } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { toneText } from "@/lib/tone";
import { EmptyState } from "@/components/ui/primitives";
import { riskTone } from "./bits";
import { LAND_PATHS } from "./world-paths";

/** Equirectangular projection onto the design's 1000 × 500 world, viewBox y 30..390. */
function project(code: string): [number, number] {
  const p = PORTS[code];
  if (!p) return [500, 200];
  return [((p.lon + 180) / 360) * 1000, ((90 - p.lat) / 180) * 500];
}

function lane(pol: string, pod: string) {
  const [x0, y0] = project(pol);
  const [x2, y2] = project(pod);
  const d = Math.hypot(x2 - x0, y2 - y0);
  const x1 = (x0 + x2) / 2;
  const y1 = (y0 + y2) / 2 - 0.22 * d;
  return { x0, y0, x1, y1, x2, y2, d: `M${x0.toFixed(1)} ${y0.toFixed(1)} Q${x1.toFixed(1)} ${y1.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}` };
}

function at(l: ReturnType<typeof lane>, t: number) {
  const u = 1 - t;
  return { x: u * u * l.x0 + 2 * u * t * l.x1 + t * t * l.x2, y: u * u * l.y0 + 2 * u * t * l.y1 + t * t * l.y2 };
}

const RING: Record<MapVessel["risk"], string> = { blocking: "border-block", watch: "border-warn", on_track: "border-ok" };
const DOT: Record<MapVessel["risk"], string> = { blocking: "bg-block", watch: "bg-warn", on_track: "bg-ok" };
const STAGE_COLOR: Record<MapVessel["risk"], string> = { blocking: "text-block", watch: "text-warn-ink", on_track: "text-ok-ink" };

export function MapView({ data }: { data: ShipmentMap }) {
  const [selId, setSel] = useState<string | null>(null);
  const now = useNow(30_000);
  if (data.vessels.length === 0) return <EmptyState title="Nothing on the map">No shipments match these filters.</EmptyState>;
  const sel = data.vessels.find((v) => v.id === selId) ?? data.vessels.find((v) => v.progress > 0 && v.progress < 1) ?? data.vessels[0];
  const lanes = data.lanes.map((l) => ({ ...l, geo: lane(l.pol, l.pod) }));
  const ms = Date.parse(sel.next_deadline.at) - now;

  return (
    <div className="flex animate-up flex-wrap items-start gap-3.5 [animation-delay:0.08s]">
      <section aria-label="Lanes map" className="flex min-w-0 flex-[3_1_560px] flex-col gap-2.5 rounded-card border border-hairline bg-sunken p-3.5">
        <div className="flex flex-wrap justify-between gap-2 text-[12.5px] text-ink-4">
          <span>Live lanes from India&apos;s west and south coast · positions from carrier events</span>
          <span className="flex gap-3">
            <span><span className="mr-1.5 inline-block size-[7px] rounded-full bg-ok" />On track</span>
            <span><span className="mr-1.5 inline-block size-[7px] rounded-full bg-warn" />At risk</span>
            <span><span className="mr-1.5 inline-block size-[7px] rounded-full bg-block" />Blocked</span>
          </span>
        </div>
        <div className="relative aspect-[1000/360] w-full">
          <svg viewBox="0 30 1000 360" preserveAspectRatio="none" role="img" aria-label={`World map with ${lanes.length} trade lanes`} className="absolute inset-0 size-full">
            {LAND_PATHS.map((d, i) => (
              <path key={i} d={d} fill="#ececE6" />
            ))}
            {lanes.map((l) => (
              <path key={l.pol + l.pod} id={`lane-${l.pol}-${l.pod}`} d={l.geo.d} fill="none" stroke="#b9ddf4" strokeWidth={1.4} strokeDasharray="3 4" />
            ))}
            <g className="motion-reduce:hidden" aria-hidden="true">
              {lanes.map((l, j) =>
                [0, 0.5].map((o) => (
                  <circle key={l.pol + l.pod + o} r={2.2} fill="#1673c8" opacity={0.55}>
                    <animateMotion dur={`${(9 + (j % 4) * 1.3).toFixed(1)}s`} begin={`-${(o * 9 + j * 1.1).toFixed(1)}s`} repeatCount="indefinite" path={l.geo.d} />
                  </circle>
                )),
              )}
            </g>
            {[...new Set(lanes.flatMap((l) => [l.pol, l.pod]))].map((c) => {
              const [x, y] = project(c);
              return (
                <g key={c}>
                  <circle cx={x} cy={y} r={2.6} fill="#1f2a3a" />
                  <text x={x + 5} y={y - 4} fontSize={8.5} fill="#71717a" fontFamily="var(--font-geist-mono), monospace">
                    {c}
                  </text>
                </g>
              );
            })}
          </svg>
          {data.vessels.map((v) => {
            const l = lane(v.pol, v.pod);
            const p = at(l, Math.min(Math.max(v.progress, 0), 1));
            const on = v.id === sel.id;
            return (
              <button
                key={v.id}
                type="button"
                onClick={() => setSel(v.id)}
                aria-label={`${v.ref}, ${v.customer}`}
                aria-pressed={on}
                title={v.ref}
                className={cn(
                  "press absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] bg-white p-0",
                  RING[v.risk],
                  on ? "z-10 size-4 shadow-[0_0_0_4px_rgb(22_115_200/0.18)]" : "size-3 shadow-[0_1px_3px_rgb(24_24_27/0.2)]",
                )}
                style={{ left: `${(p.x / 10).toFixed(2)}%`, top: `${((p.y - 30) / 3.6).toFixed(2)}%` }}
              />
            );
          })}
        </div>
      </section>
      <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-2.5">
        <div className="lift flex flex-col gap-2 rounded-card border border-hairline px-4 py-3.5" aria-live="polite">
          <div className="flex items-center justify-between">
            <span className="mono font-medium">{sel.ref}</span>
            <span className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-medium", STAGE_COLOR[sel.risk])}>
              <span className={cn("size-[7px] rounded-full", DOT[sel.risk])} />
              {sel.stage_label}
            </span>
          </div>
          <div className="text-[13px] text-ink-2">{sel.customer}</div>
          <div className="text-[12.5px] text-ink-4">{sel.cargo}</div>
          <div className="mono text-[12.5px] text-ink-3">
            {sel.pol} → {sel.pod} · {sel.vessel}
          </div>
          <div className="flex justify-between border-t border-line-soft pt-2 text-[12.5px]">
            <span className="text-ink-4">{sel.next_deadline.label}</span>
            <span className={cn("mono", sel.risk === "on_track" ? "text-ink" : toneText[riskTone[sel.risk]])} suppressHydrationWarning>
              {formatDuration(ms)}
            </span>
          </div>
          <Link href={`/shipments/${sel.id}`} className="text-[13px] font-medium">
            Open shipment file →
          </Link>
        </div>
        <div className="overflow-hidden rounded-card border border-hairline">
          <div className="bg-subtle px-3.5 py-[9px] text-[12px] text-ink-4">On the map</div>
          <div className="max-h-[360px] overflow-y-auto">
            {data.vessels.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSel(v.id)}
                aria-pressed={v.id === sel.id}
                className={cn("flex min-h-9 w-full items-center justify-between gap-2 border-t border-canvas px-3.5 py-2 text-left text-[12.5px] text-ink transition-colors hover:bg-subtle max-md:min-h-11", v.id === sel.id ? "bg-[#f1f8fd]" : "bg-white")}
              >
                <span className="flex items-center gap-2">
                  <span className={cn("size-[7px] rounded-full", DOT[v.risk])} aria-hidden="true" />
                  <span className="mono">{v.ref}</span>
                </span>
                <span className="mono text-ink-4">{v.pod}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>
    </div>
  );
}
