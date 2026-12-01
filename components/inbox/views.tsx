"use client";

import { useCallback, useMemo } from "react";
import { THREAD_STATUSES, STATUS_LABEL, statusRefusal, useSetThreadStatus, type InboxChannel, type InboxGroupBy, type ThreadRow, type ThreadStatus } from "@/lib/api/inbox/legacy";
import type { Tone } from "@/lib/api/core/types";
import { dayKey } from "@/lib/dates";
import { formatDate, formatTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Board, Calendar, Timeline, type BarTone, type BoardColumn, type CalendarEvent, type TimelineRow } from "@/components/views";
import { CHANNEL_LABEL, ChannelChip, TagPill } from "./parts";

export const threadHref = (id: string) => `/inbox?thread=${encodeURIComponent(id)}`;

/** "14:05" today, "28 Nov 14:05" otherwise (tenant time). */
export function when(iso: string, now = Date.now()): string {
  return dayKey(iso) === dayKey(now) ? formatTime(iso) : `${formatDate(iso)} ${formatTime(iso)}`;
}

const refLabel = (t: ThreadRow) => t.link?.label ?? t.unlinked_label ?? "Needs linking";

function ThreadCard({ t, now }: { t: ThreadRow; now: number }) {
  const overdue = !!t.follow_up_at && Date.parse(t.follow_up_at) < now;
  return (
    <>
      <span className="flex w-full items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <ChannelChip channel={t.channel} />
          <span className={cn("truncate text-[13px]", t.unread ? "font-semibold" : "font-medium")}>
            {t.from}
            {t.unread && <span className="sr-only"> (unread)</span>}
          </span>
        </span>
        <span className="mono shrink-0 text-[11.5px] text-ink-4" suppressHydrationWarning>
          {when(t.last_at, now)}
        </span>
      </span>
      <span className="line-clamp-2 text-[13px] leading-[1.4] text-ink-2">{t.subject}</span>
      <span className="flex flex-wrap items-center gap-1.5">
        <TagPill kind={t.tag.kind}>{t.tag.label}</TagPill>
        <span className="mono text-[11.5px] text-ink-4">{refLabel(t)}</span>
      </span>
      {t.follow_up_at && (
        <span className={cn("flex items-center gap-1.5 border-t border-canvas pt-2 text-[12px]", overdue ? "text-block-ink" : "text-warn-ink")} suppressHydrationWarning>
          <span className={cn("size-1.5 rotate-45 rounded-[1px]", overdue ? "bg-block" : "bg-warn")} aria-hidden="true" />
          {overdue ? "Follow-up overdue" : "Follow-up due"} · {when(t.follow_up_at, now)}
        </span>
      )}
    </>
  );
}

const STATUS_GLYPH: Record<ThreadStatus, string> = { needs_action: "bg-warn", waiting: "bg-action", done: "bg-ok" };
const CHANNELS: InboxChannel[] = ["email", "whatsapp", "portal"];

export function InboxBoard({ rows, groupBy, now }: { rows: ThreadRow[]; groupBy: InboxGroupBy; now: number }) {
  const setStatus = useSetThreadStatus();
  const { mutateAsync } = setStatus;

  const columns: BoardColumn<ThreadRow>[] = useMemo(
    () =>
      groupBy === "status"
        ? THREAD_STATUSES.map((s) => ({
          key: s.key,
          label: s.label,
          glyph: <span className={cn("size-2 rounded-full", STATUS_GLYPH[s.key])} aria-hidden="true" />,
          items: rows.filter((t) => t.status === s.key),
        }))
        : CHANNELS.map((c) => ({ key: c, label: CHANNEL_LABEL[c], items: rows.filter((t) => t.channel === c) })),
    [rows, groupBy],
  );

  const check = useCallback((t: ThreadRow, _from: string, to: string) => statusRefusal(t, to as ThreadStatus), []);
  const onMove = useCallback((t: ThreadRow, _from: string, to: string) => mutateAsync({ id: t.id, status: to as ThreadStatus }), [mutateAsync]);
  const move = useMemo(() => ({ check, onMove }), [check, onMove]);

  return (
    <Board
      label={groupBy === "status" ? "Threads by status" : "Threads by channel"}
      columns={columns}
      getId={(t) => t.id}
      getLabel={(t) => `${t.from} · ${t.subject}`}
      renderCard={(t) => <ThreadCard t={t} now={now} />}
      href={(t) => threadHref(t.id)}
      move={groupBy === "status" ? move : undefined}
      lockedReason="A thread stays on the channel it arrived on. Group by status to move threads."
      emptyText="No threads"
    />
  );
}

const BAR_TONE = (t: ThreadRow): BarTone => (t.security_status === "held" ? "block" : t.status === "needs_action" ? "action" : t.status === "waiting" ? "soft" : "neutral");

export function InboxTimeline({ rows, now }: { rows: ThreadRow[]; now: number }) {
  const items: TimelineRow[] = rows.map((t) => {
    const overdue = !!t.follow_up_at && Date.parse(t.follow_up_at) < now;
    return {
      id: t.id,
      title: t.from,
      subtitle: t.subject,
      caption: t.follow_up_at ? `Follow-up ${when(t.follow_up_at, now)}` : `Last ${when(t.last_at, now)}`,
      ariaLabel: `${t.from} · ${t.subject} · ${STATUS_LABEL[t.status]}, first message ${when(t.first_at, now)}, last ${when(t.last_at, now)}${t.follow_up_at ? `, follow-up ${overdue ? "overdue since" : "due"} ${when(t.follow_up_at, now)}` : ""}`,
      href: threadHref(t.id),
      bars: [{ start: t.first_at, end: Math.max(Date.parse(t.last_at), Date.parse(t.first_at) + 20 * 60_000), tone: BAR_TONE(t), label: `First ${when(t.first_at, now)} → last ${when(t.last_at, now)}` }],
      marks: t.follow_up_at ? [{ at: t.follow_up_at, tone: overdue ? "block" : "warn", label: overdue ? "Follow-up overdue" : "Follow-up due" }] : [],
    };
  });
  return (
    <Timeline
      label="Threads over time"
      rows={items}
      now={now}
      defaultZoom="2w"
      rowLabel="Thread"
      legend={[
        { tone: "action", label: "Needs action" },
        { tone: "soft", label: "Waiting on them" },
        { tone: "neutral", label: "Done" },
        { tone: "block", label: "Held" },
        { tone: "warn", label: "Follow-up due", mark: true },
      ]}
      empty={{ title: "No messages in this window", body: "Move the window or zoom out to see older threads." }}
    />
  );
}

const RECEIVED_TONE = (t: ThreadRow): Tone => (t.security_status === "held" ? "block" : t.status === "needs_action" ? "info" : "neutral");

export function InboxCalendar({ rows, now }: { rows: ThreadRow[]; now: number }) {
  const events: CalendarEvent[] = rows.flatMap((t) => {
    const out: CalendarEvent[] = [{ id: `${t.id}:last`, at: t.last_at, title: `${t.from}: ${t.subject}`, meta: refLabel(t), tone: RECEIVED_TONE(t), href: threadHref(t.id) }];
    if (t.follow_up_at) {
      const overdue = Date.parse(t.follow_up_at) < now;
      out.push({ id: `${t.id}:follow-up`, at: t.follow_up_at, title: `Follow up · ${t.from}`, meta: refLabel(t), tone: overdue ? "block" : "warn", href: threadHref(t.id) });
    }
    return out;
  });
  return <Calendar label="Messages and follow-ups" events={events} now={now} caption="Latest message received in each thread, and follow-ups due." />;
}
