// Pure builders for the Documents index views (board columns, timeline rows, calendar events).
import type { Tone } from "@/lib/api/core/types";
import type { DocumentSummary, ReviewStatus } from "@/lib/api/documents/legacy";
import { formatDate, formatTime } from "@/lib/format";
import type { BarTone, CalendarEvent, TimelineBar, TimelineRow } from "@/components/views";
import { reviewState, sourceLine } from "./status";

export const STATUS_COLUMNS: { key: ReviewStatus; label: string; tone: Tone }[] = [
  { key: "reading", label: "Reading", tone: "neutral" },
  { key: "needs_review", label: "Needs review", tone: "warn" },
  { key: "correction_requested", label: "Correction requested", tone: "info" },
  { key: "checked", label: "Checked", tone: "ok" },
];

export function byStatus(docs: DocumentSummary[]) {
  return STATUS_COLUMNS.map((c) => ({ ...c, items: docs.filter((d) => d.review === c.key) }));
}

/** One column per shipment, in reference order. Columns for shipments with no documents left are not shown. */
export function byShipment(docs: DocumentSummary[]) {
  const refs = [...new Set(docs.map((d) => d.shipment_ref))].sort();
  return refs.map((ref) => {
    const items = docs.filter((d) => d.shipment_ref === ref);
    return { key: ref, label: `${ref} · ${items[0].customer}`, items };
  });
}

const DAY_MS = 86_400_000;
const docHref = (d: DocumentSummary) => `/documents/${d.id}`;

/** A cut-off is urgent for a document still waiting on review when it falls within the next 24 hours. */
export function cutoffUrgent(d: DocumentSummary, now: number): boolean {
  if (!d.cutoff || d.review === "checked") return false;
  const left = Date.parse(d.cutoff.at) - now;
  return left >= 0 && left <= DAY_MS;
}

const REVIEW_BAR: Record<Exclude<ReviewStatus, "reading">, { tone: BarTone; label: string }> = {
  needs_review: { tone: "warn", label: "Waiting on review" },
  correction_requested: { tone: "action", label: "Correction requested" },
  checked: { tone: "ok", label: "Checked" },
};

const stamp = (iso: string) => `${formatDate(iso)} ${formatTime(iso)}`;

/** received → read → checked per document, with the shipment cut-off it matters for. */
export function timelineRows(docs: DocumentSummary[], now: number): TimelineRow[] {
  return docs.map((d) => {
    const bars: TimelineBar[] = [{ start: d.received_at, end: d.read_at ?? now, tone: "soft", label: "Reading" }];
    if (d.read_at && d.review !== "reading") {
      const r = REVIEW_BAR[d.review];
      bars.push({ start: d.read_at, end: d.reviewed_at ?? now, tone: d.review === "needs_review" && d.finding_counts.open_blocking > 0 ? "block" : r.tone, label: r.label });
    }
    const steps = [
      `Received ${stamp(d.received_at)}`,
      d.read_at ? `read ${formatTime(d.read_at)}` : "reading",
      d.reviewed_at ? `${d.review === "checked" ? "checked" : "correction requested"} ${stamp(d.reviewed_at)}` : d.review === "needs_review" ? "waiting on review" : null,
    ].filter(Boolean);
    const state =
      d.review === "reading" ? "reading" : d.reviewed_at ? `${d.review === "checked" ? "checked" : "correction"} ${formatDate(d.reviewed_at)}` : d.review === "needs_review" ? "needs review" : reviewState(d).label.toLowerCase();
    return {
      id: d.id,
      title: d.title,
      subtitle: `${d.shipment_ref} · ${sourceLine(d)}`,
      // short: on phones it shares a line with the title
      caption: `${formatDate(d.received_at)} → ${state}`,
      ariaLabel: `${d.title}, ${d.shipment_ref}: ${reviewState(d).label}. ${steps.join(", ")}`,
      href: docHref(d),
      bars,
      marks: d.cutoff ? [{ at: d.cutoff.at, tone: cutoffUrgent(d, now) ? "block" : "info", label: `${d.cutoff.label} · ${d.shipment_ref}` }] : [],
    };
  });
}

/** Received dates per document, plus each shipment cut-off the listed documents matter for (once per shipment). */
export function calendarEvents(docs: DocumentSummary[], now: number): CalendarEvent[] {
  const received: CalendarEvent[] = docs.map((d) => ({
    id: `received-${d.id}`,
    at: d.received_at,
    title: `${d.title} received`,
    meta: `${d.shipment_ref} · ${reviewState(d).label}`,
    tone: reviewState(d).tone,
    href: docHref(d),
  }));
  const cutoffs = new Map<string, DocumentSummary[]>();
  for (const d of docs) {
    if (!d.cutoff) continue;
    const k = `${d.shipment_ref}|${d.cutoff.label}`;
    cutoffs.set(k, [...(cutoffs.get(k) ?? []), d]);
  }
  const deadlines: CalendarEvent[] = [...cutoffs.values()].map((ds) => {
    const d = ds[0];
    const open = ds.filter((x) => x.review !== "checked");
    const tone: Tone = open.length === 0 ? "ok" : ds.some((x) => cutoffUrgent(x, now)) ? "block" : "warn";
    return {
      id: `cutoff-${d.shipment_ref}-${d.cutoff!.label}`,
      at: d.cutoff!.at,
      title: `${d.cutoff!.label} · ${d.shipment_ref}`,
      meta: open.length ? `${open.length} document${open.length === 1 ? "" : "s"} not checked` : "Documents checked",
      tone,
      href: `/shipments/${d.shipment_ref}`,
    };
  });
  return [...received, ...deadlines];
}
