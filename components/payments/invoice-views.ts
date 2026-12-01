import type { Group, Tone } from "@/lib/api/core/types";
import type { CountryPackCopy, InvoiceRow, PaymentReminder, RealisationRow } from "@/lib/api/payments/legacy";
import { dueLabel } from "@/lib/api/payments/legacy/ageing";
import { sumMoney } from "@/lib/api/payments/money";
import { addDays, dayKey, formatDay } from "@/lib/dates";
import { formatMoney } from "@/lib/format";
import type { BarTone, CalendarEvent, TimelineBar, TimelineMark, TimelineRow } from "@/components/views";

export const shortNo = (n: string) => n.replace(/^INV\/\d{2}-\d{2}\//, "INV ");
const money0 = (m: InvoiceRow["amount"]) => formatMoney(m, { decimals: 0 });
/** A tenant-time day placed mid-day, so it sits inside its column on the timeline. */
const midday = (day: string) => `${day}T12:00:00Z`;

/** Every word must appear in the invoice number, buyer or shipment ref. */
export function matchesInvoice(r: InvoiceRow, query: string): boolean {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const hay = [r.number, shortNo(r.number), r.number.replace(/\D+/g, " "), r.buyer.name, r.shipment_ref].join(" ").toLowerCase();
  return words.every((w) => hay.includes(w));
}

/** The search applied to grouped invoices: counts and sums follow the matching invoices (exact decimals). */
export function searchGroups(groups: Group<InvoiceRow>[], query: string, keepEmpty: boolean): Group<InvoiceRow>[] {
  if (!query.trim()) return groups;
  return groups
    .map((g) => {
      const items = g.items.filter((r) => matchesInvoice(r, query));
      return { ...g, items, count: items.length, sum: g.sum ? sumMoney(items.map((r) => r.reporting_amount), g.sum.currency) : undefined };
    })
    .filter((g) => keepEmpty || g.count > 0);
}

function overdueTone(r: InvoiceRow): "block" | "warn" {
  return r.bucket === "overdue_1_30" ? "warn" : "block";
}

/** Invoice date → due date (→ promised date), with marks for reminders and the realisation deadline. */
export function invoiceTimelineRows(items: InvoiceRow[], opts: { now: number; reminders: PaymentReminder[]; pack?: CountryPackCopy; onOpen: (r: InvoiceRow) => void }): TimelineRow[] {
  const { now, reminders, pack, onOpen } = opts;
  // most urgent first: by due date
  return [...items].sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at)).map((r) => {
    const late = r.days_overdue > 0;
    const promised = r.collection_status === "promised" && r.promised_on ? r.promised_on : undefined;
    const bars: TimelineBar[] = [{ start: r.issued_at, end: r.due_at, tone: late ? "neutral" : "soft", label: r.terms }];
    if (promised && Date.parse(midday(promised)) > Date.parse(r.due_at)) {
      bars.push({ start: r.due_at, end: midday(promised), tone: "ok", label: "Promised" });
    } else if (late) {
      bars.push({ start: r.due_at, end: now, tone: overdueTone(r) as BarTone, label: dueLabel(r.due_at, now) });
    }
    const marks: TimelineMark[] = [];
    if (r.last_reminded_at) marks.push({ at: r.last_reminded_at, tone: "info", label: "Reminder sent" });
    for (const rem of reminders) {
      if (rem.invoice_id === r.id && rem.status === "ready" && rem.drafted_at) marks.push({ at: rem.drafted_at, tone: "warn", label: "Reminder drafted · waiting in Approvals" });
    }
    marks.push({ at: midday(r.realise_by), tone: "block", label: pack ? `Realise by · needed for the ${pack.certificate}` : "Realise by" });
    const caption = `Issued ${formatDay(dayKey(r.issued_at))} → due ${formatDay(dayKey(r.due_at))}${promised ? ` · promised ${formatDay(promised)}` : ""}`;
    return {
      id: r.id,
      title: r.buyer.name,
      subtitle: `${shortNo(r.number)} · ${money0(r.amount)}`,
      caption,
      ariaLabel: `${r.number}, ${r.buyer.name}, ${caption}`,
      onOpen: () => onOpen(r),
      bars,
      marks,
    };
  });
}

function dueTone(r: InvoiceRow): Tone {
  if (r.days_overdue > 0) return overdueTone(r);
  return "neutral";
}

/** Due dates, promised dates and realisation deadlines of the shown invoices, plus certificate filing deadlines. */
export function invoiceCalendarEvents(
  items: InvoiceRow[],
  opts: { now: number; realisation: RealisationRow[]; pack?: CountryPackCopy; query: string; onOpen: (r: InvoiceRow) => void; onOpenRealisation: () => void },
): CalendarEvent[] {
  const { now, realisation, pack, query, onOpen, onOpenRealisation } = opts;
  const out: CalendarEvent[] = [];
  for (const r of items) {
    const meta = `${shortNo(r.number)} · ${money0(r.amount)}`;
    out.push({ id: `${r.id}:due`, at: dayKey(r.due_at), title: `${r.buyer.name} · due`, meta, tone: dueTone(r), onOpen: () => onOpen(r) });
    if (r.collection_status === "promised" && r.promised_on) {
      out.push({ id: `${r.id}:promised`, at: r.promised_on, title: `${r.buyer.name} · promised to pay`, meta, tone: "ok", onOpen: () => onOpen(r) });
    }
    out.push({ id: `${r.id}:realise`, at: r.realise_by, title: `${r.buyer.name} · realise by`, meta, tone: "warn", onOpen: () => onOpen(r) });
  }
  const today = dayKey(now);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  for (const x of realisation) {
    if (!x.file_by || x.completed >= 3) continue;
    const hay = `${x.invoice_number} ${shortNo(x.invoice_number)} ${x.buyer}`.toLowerCase();
    if (!words.every((w) => hay.includes(w))) continue;
    const day = dayKey(x.file_by);
    const soon = day <= addDays(today, 7);
    out.push({
      id: `${x.id}:file`,
      at: day,
      title: `${x.buyer} · file ${pack?.certificate ?? "certificate"}`,
      meta: shortNo(x.invoice_number),
      tone: soon ? "block" : "warn",
      onOpen: onOpenRealisation,
    });
  }
  return out;
}

