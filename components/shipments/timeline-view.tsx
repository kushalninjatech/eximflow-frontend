"use client";

import Link from "next/link";
import { frac, type ShipmentTimeline } from "@/lib/api/shipments";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/primitives";

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;

function Legend({ from, to }: { from: number; to: number }) {
  return (
    <div className="flex flex-wrap items-center gap-3.5 border-b border-line-soft px-4 py-2.5 text-[12px] text-ink-3">
      <span className="flex items-center gap-1.5"><span className="h-2 w-[18px] rounded bg-control" aria-hidden="true" />Preparing</span>
      <span className="flex items-center gap-1.5"><span className="h-2 w-[18px] rounded bg-action" aria-hidden="true" />At sea</span>
      <span className="flex items-center gap-1.5"><span className="h-2 w-[18px] rounded bg-[#b9ddf4]" aria-hidden="true" />Payment window</span>
      <span className="flex items-center gap-1.5"><span className="size-2 rotate-45 bg-block" aria-hidden="true" />Hard cut-off</span>
      <span className="ml-auto text-ink-4" suppressHydrationWarning>
        {formatDate(new Date(from).toISOString(), { day: "numeric", month: "short", year: "numeric" })} – {formatDate(new Date(to).toISOString(), { day: "numeric", month: "short", year: "numeric" })}
      </span>
    </div>
  );
}

export function TimelineView({ data, now }: { data: ShipmentTimeline; now: number }) {
  const from = Date.parse(data.from);
  const to = Date.parse(data.to);
  const span = to - from;
  const week = (7 * 86_400_000) / span;
  const ticks = Array.from({ length: Math.floor(span / (7 * 86_400_000)) + 1 }, (_, i) => from + i * 7 * 86_400_000);
  const today = frac(now, from, to);
  const bars = (r: ShipmentTimeline["rows"][number]) => {
    const p0 = frac(r.prep_start, from, to);
    const s0 = frac(r.etd, from, to);
    const a0 = frac(r.eta, from, to);
    const a1 = frac(r.payment_end, from, to);
    return { p0, pw: Math.max(0, s0 - p0), s0, sw: Math.max(0, a0 - s0), a0, aw: Math.max(0, a1 - a0) };
  };
  const label = (r: ShipmentTimeline["rows"][number]) => `ETD ${formatDate(r.etd)} → ETA ${formatDate(r.eta)}`;

  return (
    <section aria-label="Timeline" className="animate-up overflow-hidden rounded-card border border-hairline [animation-delay:0.08s]">
      <Legend from={from} to={to} />
      {data.rows.length === 0 ? (
        <EmptyState title="No shipments in this window">Shipments that prepare, sail or wait for payment between these dates show up here.</EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto max-md:hidden">
            <div className="relative min-w-[1040px]">
              <div className="grid grid-cols-[230px_1fr] border-b border-line-soft bg-subtle">
                <span className="px-4 py-2 text-[12px] text-ink-4">Shipment</span>
                <span className="relative h-8" aria-hidden="true">
                  {ticks.map((t) => (
                    <span key={t} className="mono absolute top-[9px] -translate-x-1/2 whitespace-nowrap text-[11px] text-ink-4 first:translate-x-0" style={{ left: pct(frac(t, from, to)) }} suppressHydrationWarning>
                      {formatDate(new Date(t).toISOString())}
                    </span>
                  ))}
                </span>
              </div>
              {data.rows.map((r) => {
                const b = bars(r);
                return (
                  <Link key={r.id} href={`/shipments/${r.id}`} className="grid grid-cols-[230px_1fr] items-center border-t border-canvas text-ink transition-colors hover:bg-subtle hover:text-ink" aria-label={`${r.ref}, ${r.customer}, ${label(r)}`}>
                    <span className="min-w-0 px-4 py-2.5">
                      <span className="mono text-[12.5px] font-medium">{r.ref}</span>
                      <span className="block truncate text-[12px] text-ink-4">{r.customer}</span>
                    </span>
                    <span
                      className="relative h-11"
                      style={{ backgroundImage: `repeating-linear-gradient(90deg, transparent 0, transparent calc(${pct(week)} - 1px), #f4f4f1 calc(${pct(week)} - 1px), #f4f4f1 ${pct(week)})` }}
                    >
                      <span className="absolute top-4 h-3 rounded-md bg-control" style={{ left: pct(b.p0), width: pct(b.pw) }} />
                      <span className="absolute top-4 h-3 rounded-md bg-action shadow-[0_1px_3px_rgb(22_115_200/0.3)]" style={{ left: pct(b.s0), width: pct(b.sw) }} />
                      <span className="absolute top-4 h-3 rounded-md bg-[#b9ddf4]" style={{ left: pct(b.a0), width: pct(b.aw) }} />
                      <span className="mono absolute top-[30px] whitespace-nowrap text-[10.5px] text-ink-4" style={{ left: pct(Math.min(b.s0, 0.85)) }} suppressHydrationWarning>
                        {label(r)}
                      </span>
                      {r.marks
                        .filter((m) => Date.parse(m.at) >= from && Date.parse(m.at) <= to)
                        .map((m) => (
                          <span
                            key={m.label + m.at}
                            title={`${m.label} · ${formatDate(m.at)}`}
                            className={cn("absolute top-[15px] -ml-[5px] size-2.5 rotate-45 rounded-[2px] border-2 border-white", m.tone === "block" ? "bg-block shadow-[0_0_0_1px_#dc2626]" : "bg-warn shadow-[0_0_0_1px_#d97706]")}
                            style={{ left: pct(frac(m.at, from, to)) }}
                          />
                        ))}
                    </span>
                  </Link>
                );
              })}
              <span aria-hidden="true" className="pointer-events-none absolute bottom-0 top-8 border-l-2 border-dashed border-action" style={{ left: `calc(230px + (100% - 230px) * ${today})` }} />
              <span className="mono absolute top-0.5 -translate-x-1/2 rounded bg-action px-1.5 py-px text-[10.5px] font-semibold text-white" style={{ left: `calc(230px + (100% - 230px) * ${today})` }}>
                Today
              </span>
            </div>
          </div>
          <ul className="m-0 flex list-none flex-col p-0 md:hidden">
            {data.rows.map((r) => {
              const b = bars(r);
              return (
                <li key={r.id}>
                  <Link href={`/shipments/${r.id}`} className="flex flex-col gap-1.5 border-t border-canvas px-4 py-3 text-ink hover:text-ink">
                    <span className="flex justify-between gap-2">
                      <span className="mono font-medium">{r.ref}</span>
                      <span className="mono text-[12px] text-ink-3" suppressHydrationWarning>{label(r)}</span>
                    </span>
                    <span className="relative h-2.5 overflow-hidden rounded-[5px] bg-canvas" aria-hidden="true">
                      <span className="absolute inset-y-0 bg-control" style={{ left: pct(b.p0), width: pct(b.pw) }} />
                      <span className="absolute inset-y-0 bg-action" style={{ left: pct(b.s0), width: pct(b.sw) }} />
                      <span className="absolute inset-y-0 bg-[#b9ddf4]" style={{ left: pct(b.a0), width: pct(b.aw) }} />
                      <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: pct(today) }} />
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
