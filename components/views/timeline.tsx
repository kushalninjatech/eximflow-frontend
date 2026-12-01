"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { DAY_MS, addDays, dayKey, frac, formatDay } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { EmptyState } from "@/components/ui/primitives";
import { usePatternsT } from "@/components/patterns/i18n";

export type BarTone = "neutral" | "action" | "soft" | "ok" | "warn" | "block";
export interface TimelineBar {
  start: string | number;
  end: string | number;
  tone: BarTone;
  label?: string;
}
export interface TimelineMark {
  at: string;
  tone: "block" | "warn" | "info";
  label: string;
}
export interface TimelineRow {
  id: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Small text under the bars, e.g. "ETD 3 Dec → ETA 28 Dec". */
  caption?: string;
  ariaLabel: string;
  href?: string;
  onOpen?: () => void;
  bars: TimelineBar[];
  marks?: TimelineMark[];
}

const BAR: Record<BarTone, string> = {
  neutral: "bg-control",
  action: "bg-action shadow-[0_1px_3px_rgb(22_115_200/0.3)]",
  soft: "bg-action-line",
  ok: "bg-ok",
  warn: "bg-warn",
  block: "bg-block",
};
const MARK: Record<TimelineMark["tone"], string> = {
  block: "bg-block shadow-[0_0_0_1px_var(--color-block)]",
  warn: "bg-warn shadow-[0_0_0_1px_var(--color-warn)]",
  info: "bg-action shadow-[0_0_0_1px_var(--color-action)]",
};

const ZOOMS = [
  { key: "2w", label: "2 weeks", days: 14, before: 3 },
  { key: "6w", label: "6 weeks", days: 42, before: 7 },
  { key: "3m", label: "3 months", days: 91, before: 14 },
] as const;
type Zoom = (typeof ZOOMS)[number]["key"];

const pct = (v: number) => `${(v * 100).toFixed(2)}%`;
const ms = (v: string | number) => (typeof v === "number" ? v : Date.parse(v));
const LEFT = 230;

/**
 * Gantt-style timeline shared by every list page. Rows are drawn against a window the viewer can zoom and move;
 * rows with nothing inside the window are left out.
 */
export function Timeline({
  label,
  rows,
  now,
  legend,
  defaultZoom = "6w",
  empty,
  rowLabel,
}: {
  label: string;
  rows: TimelineRow[];
  now: number;
  legend?: { tone: BarTone | TimelineMark["tone"]; label: string; mark?: boolean }[];
  defaultZoom?: Zoom;
  empty?: { title: string; body?: string };
  rowLabel?: string;
}) {
  const t = usePatternsT();
  const emptyText = empty ?? { title: t("viewsUi.timeline.emptyTitle"), body: t("viewsUi.timeline.emptyBody") };
  const rowName = rowLabel ?? t("viewsUi.timeline.item");
  const [zoom, setZoom] = useState<Zoom>(defaultZoom);
  const [shift, setShift] = useState(0);
  const z = ZOOMS.find((x) => x.key === zoom)!;
  const startDay = addDays(dayKey(now), -z.before + shift);
  const from = Date.parse(`${startDay}T00:00:00Z`);
  const to = from + z.days * DAY_MS;
  const today = frac(now, from, to);
  const todayIn = now >= from && now <= to;
  const tickEvery = z.days <= 14 ? 1 : 7;
  const ticks = Array.from({ length: Math.floor(z.days / tickEvery) }, (_, i) => addDays(startDay, i * tickEvery));
  const step = (tickEvery * DAY_MS) / (to - from);

  const visible = rows.filter((r) => r.bars.some((b) => ms(b.start) <= to && ms(b.end) >= from) || (r.marks ?? []).some((m) => ms(m.at) >= from && ms(m.at) <= to));

  const navBtn = "press flex h-[30px] min-w-[30px] items-center justify-center rounded-control border border-control bg-panel px-2 text-[13px] text-ink-2 hover:bg-subtle max-md:h-11 max-md:min-w-11";

  return (
    <section aria-label={label} className="overflow-hidden rounded-card border border-hairline bg-panel">
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-b border-line-soft px-4 py-2.5 text-[12px] text-ink-3">
        <div className="flex items-center gap-1.5">
          <button type="button" aria-label={t("viewsUi.timeline.earlier")} onClick={() => setShift((s) => s - Math.round(z.days / 2))} className={navBtn}>
            ‹
          </button>
          <button type="button" onClick={() => setShift(0)} className={navBtn} disabled={shift === 0}>
            {t("viewsUi.today")}
          </button>
          <button type="button" aria-label={t("viewsUi.timeline.later")} onClick={() => setShift((s) => s + Math.round(z.days / 2))} className={navBtn}>
            ›
          </button>
        </div>
        <div role="group" aria-label={t("viewsUi.timeline.zoom")} className="flex gap-0.5 rounded-control bg-canvas p-[3px]">
          {ZOOMS.map((o) => (
            <button
              key={o.key}
              type="button"
              aria-pressed={zoom === o.key}
              onClick={() => setZoom(o.key)}
              className={cn("relative h-6 rounded-md px-2 text-[12px] max-md:after:absolute max-md:after:-inset-y-2.5 max-md:after:inset-x-0", zoom === o.key ? "bg-panel font-medium text-ink shadow-tab" : "text-ink-3 hover:text-ink")}
            >
              {t(`viewsUi.timeline.zooms.${o.key}`)}
            </button>
          ))}
        </div>
        {legend?.map((l) => (
          <span key={l.label} className="flex items-center gap-1.5 max-md:hidden">
            {l.mark ? <span className={cn("size-2 rotate-45", MARK[l.tone as TimelineMark["tone"]])} aria-hidden="true" /> : <span className={cn("h-2 w-[18px] rounded", BAR[l.tone as BarTone])} aria-hidden="true" />}
            {l.label}
          </span>
        ))}
        <span className="mono ml-auto text-ink-4" aria-live="polite">
          {formatDay(startDay)} – {formatDay(addDays(startDay, z.days - 1), { day: "numeric", month: "short", year: "numeric" })}
        </span>
      </div>

      {visible.length === 0 ? (
        <EmptyState title={emptyText.title}>{emptyText.body}</EmptyState>
      ) : (
        <>
          <div className="overflow-x-auto max-md:hidden">
            <div className="relative min-w-[1040px]">
              <div className="grid border-b border-line-soft bg-subtle" style={{ gridTemplateColumns: `${LEFT}px 1fr` }}>
                <span className="px-4 py-2 text-[12px] text-ink-4">{rowName}</span>
                <span className="relative h-8" aria-hidden="true">
                  {ticks.map((t, i) => (
                    <span key={t} className={cn("mono absolute top-[9px] whitespace-nowrap text-[11px] text-ink-4", i > 0 && "-translate-x-1/2")} style={{ left: pct(i * step) }}>
                      {tickEvery === 1 ? formatDay(t, { day: "numeric" }) : formatDay(t)}
                    </span>
                  ))}
                </span>
              </div>
              {visible.map((r) => {
                const inner = (
                  <>
                    <span className="min-w-0 px-4 py-2.5">
                      <span className="block truncate text-[13px] font-medium">{r.title}</span>
                      {r.subtitle && <span className="block truncate text-[12px] text-ink-4">{r.subtitle}</span>}
                    </span>
                    <span
                      className="relative h-11"
                      style={{ backgroundImage: `repeating-linear-gradient(90deg, transparent 0, transparent calc(${pct(step)} - 1px), var(--color-canvas) calc(${pct(step)} - 1px), var(--color-canvas) ${pct(step)})` }}
                    >
                      {r.bars.map((b, i) => {
                        const a = frac(b.start, from, to);
                        const w = Math.max(0, frac(b.end, from, to) - a);
                        return w > 0 ? <span key={i} title={b.label} className={cn("absolute top-4 h-3 rounded-md", BAR[b.tone])} style={{ left: pct(a), width: pct(Math.max(w, 0.004)) }} /> : null;
                      })}
                      {r.caption && (
                        <span className="mono absolute top-[30px] whitespace-nowrap text-[10.5px] text-ink-4" style={{ left: pct(Math.min(frac(r.bars[0]?.start ?? from, from, to), 0.8)) }}>
                          {r.caption}
                        </span>
                      )}
                      {r.marks
                        ?.filter((m) => Date.parse(m.at) >= from && Date.parse(m.at) <= to)
                        .map((m) => (
                          <span key={m.label + m.at} title={`${m.label} · ${formatDay(dayKey(m.at))}`} className={cn("absolute top-[15px] -ml-[5px] size-2.5 rotate-45 rounded-[2px] border-2 border-white", MARK[m.tone])} style={{ left: pct(frac(m.at, from, to)) }} />
                        ))}
                    </span>
                  </>
                );
                const cls = "grid items-center border-t border-canvas text-left text-ink transition-colors hover:bg-subtle hover:text-ink";
                const style = { gridTemplateColumns: `${LEFT}px 1fr` };
                return r.href ? (
                  <Link key={r.id} href={r.href} aria-label={r.ariaLabel} className={cls} style={style}>
                    {inner}
                  </Link>
                ) : (
                  <button key={r.id} type="button" onClick={r.onOpen} aria-label={r.ariaLabel} className={cn(cls, "w-full")} style={style} disabled={!r.onOpen}>
                    {inner}
                  </button>
                );
              })}
              {todayIn && (
                <>
                  <span aria-hidden="true" className="pointer-events-none absolute bottom-0 top-8 border-l-2 border-dashed border-action" style={{ left: `calc(${LEFT}px + (100% - ${LEFT}px) * ${today})` }} />
                  <span aria-hidden="true" className="mono absolute top-0.5 -translate-x-1/2 rounded bg-action px-1.5 py-px text-[10.5px] font-semibold text-on-action" style={{ left: `calc(${LEFT}px + (100% - ${LEFT}px) * ${today})` }}>
                    {t("viewsUi.today")}
                  </span>
                </>
              )}
            </div>
          </div>
          <ul className="m-0 flex list-none flex-col p-0 md:hidden">
            {visible.map((r) => {
              const inner = (
                <>
                  <span className="flex justify-between gap-2">
                    <span className="min-w-0 truncate font-medium">{r.title}</span>
                    {r.caption && <span className="mono shrink-0 text-[11.5px] text-ink-3">{r.caption}</span>}
                  </span>
                  {r.subtitle && <span className="truncate text-[12px] text-ink-4">{r.subtitle}</span>}
                  <span className="relative h-2.5 overflow-hidden rounded-[5px] bg-canvas" aria-hidden="true">
                    {r.bars.map((b, i) => {
                      const a = frac(b.start, from, to);
                      return <span key={i} className={cn("absolute inset-y-0", BAR[b.tone])} style={{ left: pct(a), width: pct(Math.max(0, frac(b.end, from, to) - a)) }} />;
                    })}
                    {todayIn && <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: pct(today) }} />}
                  </span>
                </>
              );
              const cls = "flex w-full flex-col gap-1.5 border-t border-canvas px-4 py-3 text-left text-ink hover:text-ink";
              return (
                <li key={r.id}>
                  {r.href ? (
                    <Link href={r.href} aria-label={r.ariaLabel} className={cls}>
                      {inner}
                    </Link>
                  ) : (
                    <button type="button" onClick={r.onOpen} aria-label={r.ariaLabel} className={cls} disabled={!r.onOpen}>
                      {inner}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
