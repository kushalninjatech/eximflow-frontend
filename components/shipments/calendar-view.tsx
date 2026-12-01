"use client";

import Link from "next/link";
import type { Tone } from "@/lib/api/core/types";
import { addDays, type ShipmentCalendar } from "@/lib/api/shipments";
import { cn } from "@/lib/cn";

const EVENT: Record<Tone, string> = {
  block: "border-block bg-block-tint",
  warn: "border-warn bg-warn-tint",
  info: "border-action bg-action-tint",
  ok: "border-ok bg-ok-tint",
  neutral: "border-ink-4 bg-canvas",
};
const EVENT_TEXT: Record<Tone, string> = { block: "text-block-ink", warn: "text-warn-ink", info: "text-action", ok: "text-ok-ink", neutral: "text-ink-3" };

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dayNum(d: string) {
  return Number(d.slice(8, 10));
}

function rangeLabel(week: string) {
  const end = addDays(week, 6);
  const fmt = (d: string, withYear: boolean) =>
    new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: withYear ? "numeric" : undefined, timeZone: "UTC" }).format(new Date(`${d}T00:00:00Z`));
  return `${fmt(week, false)} – ${fmt(end, true)}`;
}

export function CalendarView({ data, today, onWeek, loading }: { data: ShipmentCalendar; today: string; onWeek: (delta: number) => void; loading: boolean }) {
  return (
    <section aria-label="Week calendar" className="flex animate-up flex-col gap-2.5 [animation-delay:0.08s]">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button type="button" aria-label="Previous week" onClick={() => onWeek(-1)} className="press flex size-[30px] items-center justify-center rounded-control border border-control bg-white text-ink-2 max-md:size-11">
            ‹
          </button>
          <h2 className="m-0 text-[14px] font-semibold" aria-live="polite">
            {rangeLabel(data.week)}
          </h2>
          <button type="button" aria-label="Next week" onClick={() => onWeek(1)} className="press flex size-[30px] items-center justify-center rounded-control border border-control bg-white text-ink-2 max-md:size-11">
            ›
          </button>
          {data.days[0]?.date && data.days.every((d) => d.date !== today) && (
            <button type="button" onClick={() => onWeek(0)} className="ml-1 text-[12.5px] font-medium text-action hover:underline">
              This week
            </button>
          )}
        </div>
        <span className="text-[12.5px] text-ink-4">Cut-offs, sailings, arrivals and payment dates from every booking</span>
      </div>
      <div className={cn("grid grid-cols-1 gap-2 transition-opacity md:grid-cols-7", loading && "opacity-60")}>
        {data.days.map((d, i) => {
          const isToday = d.date === today;
          return (
            <div
              key={d.date}
              aria-label={`${DOW[i]} ${dayNum(d.date)}${isToday ? ", today" : ""}`}
              role="group"
              className={cn("flex flex-col gap-2 rounded-card border p-2.5 md:min-h-[220px]", isToday ? "border-[#b9ddf4] bg-[#f7fbfe]" : "border-hairline bg-white")}
            >
              <div className="flex items-baseline justify-between">
                <span className="text-[12px] text-ink-4">{DOW[i]}</span>
                <span className={cn("mono text-[18px]", isToday ? "font-bold text-action" : "font-medium text-ink")}>{dayNum(d.date)}</span>
              </div>
              {d.events.map((e) => (
                <Link
                  key={e.id}
                  href={`/shipments/${e.shipment_id}`}
                  className={cn("lift flex flex-col gap-[3px] rounded-control border-l-[3px] px-[9px] py-[7px] text-ink hover:text-ink", EVENT[e.tone])}
                >
                  <span className={cn("mono text-[11px] font-semibold", EVENT_TEXT[e.tone])}>{e.time_label}</span>
                  <span className="text-[12px] leading-[1.35]">{e.label}</span>
                  <span className="mono text-[11px] text-ink-4">{e.ref}</span>
                </Link>
              ))}
              {d.events.length === 0 && <span className="mt-1 text-[12px] text-ink-4">Nothing due</span>}
            </div>
          );
        })}
      </div>
    </section>
  );
}
