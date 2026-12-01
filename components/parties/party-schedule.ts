import type { PartyEvent, PartyRow, PartySchedule } from "@/lib/api/parties/legacy";
import { dayKey, formatDay } from "@/lib/dates";
import { formatMoneyCompact } from "@/lib/format";
import type { BarTone, CalendarEvent, TimelineMark, TimelineRow } from "@/components/views";
import { dueTone } from "@/components/orders/schedule";
import { typeLabel } from "./party-groups";

export const PARTY_TIMELINE_LEGEND: { tone: BarTone | TimelineMark["tone"]; label: string; mark?: boolean }[] = [
  { tone: "soft", label: "Open order" },
  { tone: "action", label: "Shipment" },
  { tone: "warn", label: "Follow-up or payment due", mark: true },
  { tone: "info", label: "Fact to confirm", mark: true },
];

const SHORT: Record<PartyEvent["kind"], string> = { follow_up: "Follow-up", payment_due: "Payment", sailing: "Sails", arrival: "Arrives", fact_review: "Confirm fact" };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Only the visible parties, in directory order. */
function visible(rows: PartyRow[], schedule: PartySchedule[]) {
  const byId = new Map(schedule.map((s) => [s.party_id, s]));
  return rows.flatMap((p) => {
    const s = byId.get(p.id);
    return s ? [{ p, s }] : [];
  });
}

/** One row per party: the windows of its open orders and shipments, with what is due marked on top. */
export function partyTimelineRows(rows: PartyRow[], schedule: PartySchedule[], now: number, open: (id: string) => void): TimelineRow[] {
  return visible(rows, schedule)
    .filter(({ s }) => s.windows.length > 0 || s.events.some((e) => e.kind !== "sailing" && e.kind !== "arrival"))
    .map(({ p, s }) => {
      const orders = s.windows.filter((w) => w.kind === "order").length;
      const shipments = s.windows.filter((w) => w.kind === "shipment").length;
      const marks: TimelineMark[] = s.events
        .filter((e) => e.kind === "follow_up" || e.kind === "payment_due" || e.kind === "fact_review")
        .map((e) => {
          const at = e.at.length === 10 ? `${e.at}T12:00:00Z` : e.at;
          const tone: TimelineMark["tone"] = e.kind === "fact_review" ? "info" : dueTone(e.at, now) === "block" ? "block" : "warn";
          return { at, tone, label: [e.title, e.ref].filter(Boolean).join(" · ") };
        });
      const next = s.events
        .filter((e) => e.kind !== "fact_review" && Date.parse(e.at.length === 10 ? `${e.at}T23:59:59Z` : e.at) >= now)
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
      // Short, so phones keep room for the name beside it; the full text is in the row's label and the marks.
      const nextDay = next ? formatDay(next.at.length === 10 ? next.at : dayKey(next.at)) : "";
      const caption = next ? `${SHORT[next.kind]} ${nextDay}` : undefined;
      const nextText = next ? `next: ${next.title}${next.ref ? ` ${next.ref}` : ""}, ${nextDay}` : "";
      const counts = [orders ? plural(orders, "order", "orders") : null, shipments ? plural(shipments, "shipment", "shipments") : null].filter(Boolean).join(" · ");
      return {
        id: p.id,
        title: p.name,
        subtitle: [typeLabel(p.type), counts].filter(Boolean).join(" · "),
        caption,
        ariaLabel: `${p.name}, ${typeLabel(p.type)}${counts ? `, ${counts}` : ""}${nextText ? `, ${nextText}` : ""}`,
        onOpen: () => open(p.id),
        bars: s.windows.map((w) => ({ start: w.start, end: w.end, tone: w.kind === "order" ? ("soft" as const) : ("action" as const), label: w.label })),
        marks,
      };
    });
}

/**
 * Follow-ups, payments due from the party, sailings and arrivals, and learned facts to confirm.
 * A shipment is on several parties (buyer, forwarder, carrier…); its sailing and arrival show once, on the first
 * visible party, so the calendar isn't repeated four times over.
 */
export function partyCalendarEvents(rows: PartyRow[], schedule: PartySchedule[], now: number, open: (id: string) => void): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  const shipmentEvents = new Map<string, { e: CalendarEvent; names: string[] }>();
  for (const { p, s } of visible(rows, schedule)) {
    const go = () => open(p.id);
    for (const e of s.events) {
      if (e.kind === "sailing" || e.kind === "arrival") {
        const key = `${e.kind}-${e.ref}`;
        const seen = shipmentEvents.get(key);
        if (seen) seen.names.push(p.name);
        else shipmentEvents.set(key, { e: { id: key, at: e.at, title: `${e.ref} ${e.kind === "sailing" ? "sails" : "arrives"}`, tone: "info", onOpen: go }, names: [p.name] });
        continue;
      }
      const title = e.kind === "fact_review" ? `Confirm learned fact · ${p.name}` : `${e.title} · ${p.name}`;
      const meta = [e.ref, e.amount ? formatMoneyCompact(e.amount) : null].filter(Boolean).join(" · ") || undefined;
      out.push({ id: e.id, at: e.at, title, meta, tone: e.kind === "fact_review" ? "neutral" : dueTone(e.at, now), onOpen: go });
    }
  }
  for (const { e, names } of shipmentEvents.values()) out.push({ ...e, meta: names.length > 1 ? `${names[0]} +${names.length - 1}` : names[0] });
  return out;
}
