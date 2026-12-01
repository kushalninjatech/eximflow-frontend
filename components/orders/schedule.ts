import type { Tone } from "@/lib/api/core/types";
import { STAGE_NAME, type OrderRow } from "@/lib/api/orders";
import { DAY_MS, addDays, dayKey, formatDay } from "@/lib/dates";
import type { BarTone, CalendarEvent, TimelineBar, TimelineMark, TimelineRow } from "@/components/views";

/** End of a YYYY-MM-DD day as an instant, so a bar that ends on a day covers it. */
const endOf = (day: string) => `${addDays(day, 1)}T00:00:00Z`;
const iso = (ms: number) => new Date(ms).toISOString();

/** Overdue → block, due within two days → warn, later → neutral. Works for instants and plain days. */
export function dueTone(at: string, now: number): Tone {
  const day = at.length === 10 ? at : dayKey(at);
  const today = dayKey(now);
  if (at.length === 10 ? day < today : Date.parse(at) < now) return "block";
  return day <= addDays(today, 2) ? "warn" : "neutral";
}

const markTone = (t: Tone): TimelineMark["tone"] => (t === "block" ? "block" : "warn");

export const ORDER_TIMELINE_LEGEND: { tone: BarTone | TimelineMark["tone"]; label: string; mark?: boolean }[] = [
  { tone: "neutral", label: "Requirement" },
  { tone: "soft", label: "Quotation out" },
  { tone: "action", label: "PO → PI" },
  { tone: "ok", label: "PI → delivery" },
  { tone: "warn", label: "Due", mark: true },
  { tone: "info", label: "Delivery", mark: true },
];

/** One row per order: requirement received → quotation (until valid) → PO → PI → requested delivery. */
export function orderTimelineRows(rows: OrderRow[], now: number, open: (id: string) => void): TimelineRow[] {
  return rows.map((o) => {
    const d = o.dates;
    const nowIso = iso(now);
    const bars: TimelineBar[] = [{ start: d.received_at, end: d.quote_sent_at ?? nowIso, tone: "neutral", label: "Requirement" }];
    if (d.quote_sent_at) {
      const quoteEnd = d.po_received_at ?? (d.quote_valid_until ? endOf(d.quote_valid_until) : nowIso);
      bars.push({ start: d.quote_sent_at, end: quoteEnd, tone: "soft", label: d.quote_valid_until && !d.po_received_at ? `Quotation valid until ${formatDay(d.quote_valid_until)}` : "Quotation out" });
    }
    if (d.po_received_at) bars.push({ start: d.po_received_at, end: d.pi_issued_at ?? nowIso, tone: "action", label: "PO received, PI to issue" });
    if (d.pi_issued_at && d.requested_delivery) bars.push({ start: d.pi_issued_at, end: endOf(d.requested_delivery), tone: "ok", label: `PI issued, delivery by ${formatDay(d.requested_delivery)}` });

    const marks: TimelineMark[] = [];
    if (d.follow_up_due) marks.push({ at: d.follow_up_due, tone: markTone(dueTone(d.follow_up_due, now)), label: "Follow-up due" });
    if (o.stage === "po_received" && d.pi_due) marks.push({ at: `${d.pi_due}T12:00:00Z`, tone: markTone(dueTone(d.pi_due, now)), label: "PI due" });
    if (o.stage === "pi_issued" && d.advance_due) marks.push({ at: `${d.advance_due}T12:00:00Z`, tone: markTone(dueTone(d.advance_due, now)), label: "Advance due" });
    if (d.requested_delivery) marks.push({ at: `${d.requested_delivery}T12:00:00Z`, tone: "info", label: "Requested delivery" });

    // One short fact under the bars (phones show it beside the name): the quote's expiry while it is out, else the delivery.
    const caption =
      o.stage === "quotation_sent" && d.quote_valid_until ? `Valid to ${formatDay(d.quote_valid_until)}` : d.requested_delivery ? `Delivery by ${formatDay(d.requested_delivery)}` : "";
    const delivery = d.requested_delivery ? `, delivery by ${formatDay(d.requested_delivery)}` : "";

    return {
      id: o.id,
      title: o.customer,
      subtitle: `${o.ref} · ${STAGE_NAME[o.stage]}`,
      caption: caption || undefined,
      ariaLabel: `${o.ref}, ${o.customer}, ${STAGE_NAME[o.stage]}${o.stage === "quotation_sent" && caption ? `, ${caption.toLowerCase()}` : ""}${delivery}`,
      onOpen: () => open(o.id),
      bars,
      marks,
    };
  });
}

/** Follow-ups due, quotation expiry, PI and advance due dates, requested deliveries. */
export function orderCalendarEvents(rows: OrderRow[], now: number, open: (id: string) => void): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  for (const o of rows) {
    const d = o.dates;
    const go = () => open(o.id);
    if (d.follow_up_due) out.push({ id: `${o.id}-follow-up`, at: d.follow_up_due, title: `Follow up · ${o.customer}`, meta: o.ref, tone: dueTone(d.follow_up_due, now), onOpen: go });
    if (o.stage === "quotation_sent" && d.quote_valid_until) {
      const soon = Date.parse(endOf(d.quote_valid_until)) - now < 3 * DAY_MS;
      out.push({ id: `${o.id}-expiry`, at: d.quote_valid_until, title: `Quotation expires · ${o.customer}`, meta: o.ref, tone: soon ? "warn" : "neutral", onOpen: go });
    }
    if (o.stage === "po_received" && d.pi_due) out.push({ id: `${o.id}-pi`, at: d.pi_due, title: `Issue PI · ${o.customer}`, meta: o.ref, tone: dueTone(d.pi_due, now), onOpen: go });
    if (o.stage === "pi_issued" && d.advance_due) out.push({ id: `${o.id}-advance`, at: d.advance_due, title: `Advance due · ${o.customer}`, meta: o.ref, tone: dueTone(d.advance_due, now), onOpen: go });
    if (d.requested_delivery) out.push({ id: `${o.id}-delivery`, at: d.requested_delivery, title: `Requested delivery · ${o.customer}`, meta: o.ref, tone: "info", onOpen: go });
  }
  return out;
}
