"use client";

import type { ShipmentEvents, ShipmentTimeline } from "@/lib/api/shipments/legacy";
import { formatDate } from "@/lib/format";
import { Calendar, Timeline, type TimelineRow } from "@/components/views";

const LEGEND = [
  { tone: "neutral" as const, label: "Preparing" },
  { tone: "action" as const, label: "At sea" },
  { tone: "soft" as const, label: "Payment window" },
  { tone: "block" as const, label: "Hard cut-off", mark: true },
];

/** Shipments on the shared Gantt: preparing → at sea → payment window, with open cut-offs as marks. */
export function ShipmentTimelineView({ data, now, label = "Timeline" }: { data: ShipmentTimeline; now: number; label?: string }) {
  const rows: TimelineRow[] = data.rows.map((r) => {
    const caption = `ETD ${formatDate(r.etd)} → ETA ${formatDate(r.eta)}`;
    return {
      id: r.id,
      title: <span className="mono">{r.ref}</span>,
      subtitle: r.customer,
      caption,
      ariaLabel: `${r.ref}, ${r.customer}, ${caption}`,
      href: `/shipments/${r.id}`,
      bars: [
        { start: r.prep_start, end: r.etd, tone: "neutral", label: "Preparing" },
        { start: r.etd, end: r.eta, tone: "action", label: "At sea" },
        { start: r.eta, end: r.payment_end, tone: "soft", label: "Payment window" },
      ],
      marks: r.marks.map((m) => ({ at: m.at, label: m.label, tone: m.tone === "block" ? "block" : m.tone === "warn" ? "warn" : "info" })),
    };
  });
  return (
    <div className="animate-up [animation-delay:0.08s]">
      <Timeline
        label={label}
        rows={rows}
        now={now}
        legend={LEGEND}
        rowLabel="Shipment"
        empty={{ title: "No shipments in this window", body: "Shipments that prepare, sail or wait for payment between these dates show up here." }}
      />
    </div>
  );
}

/** Cut-offs, sailings, arrivals and payment dates on the shared week / month calendar. */
export function ShipmentCalendarView({ data, now }: { data: ShipmentEvents; now: number }) {
  return (
    <div className="animate-up [animation-delay:0.08s]">
      <Calendar
        label="Calendar"
        now={now}
        caption="Cut-offs, sailings, arrivals and payment dates from every booking"
        events={data.events.map((e) => ({ id: e.id, at: e.at, title: e.label, meta: e.ref, tone: e.tone, href: `/shipments/${e.shipment_id}` }))}
      />
    </div>
  );
}
