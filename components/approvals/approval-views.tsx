"use client";

import { useMemo } from "react";
import {
  assignmentRefusal,
  deadlineBucket,
  DEADLINE_BUCKETS,
  useAssignApproval,
  type Approval,
  type ApprovalsBoardGroup,
  type AssignCandidate,
} from "@/lib/api/approvals/legacy";
import type { Tone } from "@/lib/api/core/types";
import type { ApprovalLimit, TeamUser } from "@/lib/api/settings/types";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { toneDot } from "@/lib/tone";
import { Board, Calendar, Timeline, type BarTone, type BoardColumn, type CalendarEvent, type TimelineRow } from "@/components/views";
import { Avatar, Segmented } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { expiryClass, shortDuration } from "./format";

export const UNASSIGNED = "unassigned";

const BOARD_GROUPS: { key: ApprovalsBoardGroup; label: string }[] = [
  { key: "assignee", label: "Assigned to" },
  { key: "deadline", label: "By deadline" },
];

const BAR_TONE: Record<Tone, BarTone> = { block: "block", warn: "warn", info: "action", ok: "ok", neutral: "neutral" };
const MARK_TONE: Record<Tone, "block" | "warn" | "info"> = { block: "block", warn: "warn", info: "info", ok: "info", neutral: "info" };

/** Board columns for the "Assigned to" grouping: Unassigned, then every active team member. */
export function assigneeColumns(items: Approval[], users: TeamUser[]): BoardColumn<Approval>[] {
  const active = users.filter((u) => u.status === "active");
  const known = new Set(active.map((u) => u.id));
  return [
    { key: UNASSIGNED, label: "Unassigned", items: items.filter((a) => !a.assignee_id || !known.has(a.assignee_id)) },
    ...active.map((u) => ({
      key: u.id,
      label: u.name,
      glyph: <Avatar initials={u.initials} className="size-[22px] text-[9.5px]" />,
      items: items.filter((a) => a.assignee_id === u.id),
    })),
  ];
}

export function deadlineColumns(items: Approval[], now: number): BoardColumn<Approval>[] {
  return DEADLINE_BUCKETS.map((b) => ({ key: b.key, label: b.label, items: items.filter((a) => deadlineBucket(a.expires_at, now) === b.key) }));
}

function Card({ a, now, assignee }: { a: Approval; now: number; assignee?: TeamUser }) {
  return (
    <>
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-start gap-2">
          <span aria-hidden="true" className={cn("mt-[5px] size-2 shrink-0 rounded-full", toneDot[a.tone])} />
          <span className="text-[13.5px] font-medium leading-[1.35]">{a.title}</span>
        </span>
        {assignee && <Avatar initials={assignee.initials} className="size-[22px] text-[9.5px]" />}
      </span>
      <span className="truncate pl-4 text-[12.5px] text-ink-4">
        {a.target.name} · <span className="mono">{a.shipment_ref}</span>
      </span>
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-4 text-[12px]">
        <span className={cn("mono", expiryClass(a.tone))} suppressHydrationWarning>
          {Date.parse(a.expires_at) <= now ? "Expired" : `Expires in ${shortDuration(Date.parse(a.expires_at) - now)}`}
        </span>
        {a.value && <span className="mono rounded-full border border-control px-2 text-ink-3">{formatMoney(a.value, { decimals: 0 })}</span>}
      </span>
    </>
  );
}

export function ApprovalsBoard({
  items,
  users,
  limits,
  group,
  onGroup,
  now,
  onOpen,
}: {
  items: Approval[];
  users: TeamUser[];
  limits: ApprovalLimit[];
  group: ApprovalsBoardGroup;
  onGroup: (g: ApprovalsBoardGroup) => void;
  now: number;
  onOpen: (a: Approval) => void;
}) {
  const assign = useAssignApproval();
  const toast = useToast();
  const byId = useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
  const candidate = (key: string): AssignCandidate | null => {
    const u = byId.get(key);
    return u ? { id: u.id, name: u.name, role: u.role } : null;
  };
  const columns = group === "assignee" ? assigneeColumns(items, users) : deadlineColumns(items, now);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-4">
        <span>Group by</span>
        <Segmented label="Group board by" items={BOARD_GROUPS} value={group} onChange={onGroup} />
      </div>
      <Board<Approval>
        label={group === "assignee" ? "Approvals by assignee" : "Approvals by deadline"}
        columns={columns}
        getId={(a) => a.id}
        getLabel={(a) => `${a.title} · ${a.shipment_ref}`}
        renderCard={(a) => <Card a={a} now={now} assignee={group === "deadline" && a.assignee_id ? byId.get(a.assignee_id) : undefined} />}
        onOpen={onOpen}
        emptyText="Nothing here"
        move={
          group === "assignee"
            ? {
                // Dragging only changes who decides. Approving or rejecting always happens in the detail view.
                check: (a, _from, to) => assignmentRefusal(a, candidate(to), limits),
                onMove: (a, _from, to) => {
                  const user = candidate(to);
                  return assign.mutateAsync({ id: a.id, userId: user?.id ?? null }).then(() => toast(user ? `${a.title} · assigned to ${user.name}` : `${a.title} · unassigned`));
                },
              }
            : undefined
        }
        lockedReason="Grouped by when each suggestion expires, so cards can’t be moved here. Group by Assigned to to change who decides."
      />
      <p className="m-0 text-[12px] text-ink-4">Moving a card changes who decides it. Approve or reject from the list.</p>
    </div>
  );
}

export function ApprovalsTimeline({ items, now, onOpen }: { items: Approval[]; now: number; onOpen: (a: Approval) => void }) {
  const rows: TimelineRow[] = items.map((a) => ({
    id: a.id,
    title: a.title,
    subtitle: `${a.target.name} · ${a.shipment_ref}`,
    caption: `${formatTime(a.created_at)} → ${formatDate(a.expires_at)} ${formatTime(a.expires_at)}`,
    ariaLabel: `${a.title}, ${a.shipment_ref}, created ${formatDate(a.created_at)} ${formatTime(a.created_at)}, expires ${formatDate(a.expires_at)} ${formatTime(a.expires_at)}`,
    onOpen: () => onOpen(a),
    bars: [{ start: a.created_at, end: a.expires_at, tone: BAR_TONE[a.tone], label: `Open until ${a.deadline_label}` }],
    marks: [{ at: a.expires_at, tone: MARK_TONE[a.tone], label: `Expires · ${a.deadline_label}` }],
  }));
  return (
    <Timeline
      label="Approvals timeline"
      rows={rows}
      now={now}
      defaultZoom="2w"
      rowLabel="Approval"
      legend={[
        { tone: "block", label: "Deadline risk" },
        { tone: "warn", label: "Due soon" },
        { tone: "action", label: "Open" },
        { tone: "block", label: "Expires", mark: true },
      ]}
      empty={{ title: "Nothing expires in this window", body: "Move the window or zoom out to see more." }}
    />
  );
}

export function ApprovalsCalendar({ items, now, onOpen }: { items: Approval[]; now: number; onOpen: (a: Approval) => void }) {
  const events: CalendarEvent[] = items.map((a) => ({
    id: a.id,
    at: a.expires_at,
    title: a.title,
    meta: `${a.shipment_ref} · ${a.deadline_label}`,
    tone: a.tone,
    onOpen: () => onOpen(a),
  }));
  return <Calendar label="Approvals calendar" events={events} now={now} caption="When each suggestion expires" />;
}
