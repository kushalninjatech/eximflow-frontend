"use client";

import Link from "next/link";
import { useState } from "react";
import {
  useSetTaskDone,
  useShipmentMessages,
  useShipmentSteps,
  useShipmentTasks,
  type ShipmentDetail,
  type TimelineStep,
} from "@/lib/api/shipments/legacy";
import { formatDate, formatDuration, formatTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { IconChat, IconCheck, IconMail } from "@/components/ui/icons";
import { AiLabel, EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { PersonAvatar } from "./bits";

const H = 3_600_000;

export function stepWhen(st: TimelineStep, now: number): { text: string; className: string } {
  const left = Date.parse(st.at) - now;
  const date = formatDate(st.at, { day: "2-digit", month: "short" });
  if (st.state === "done") return { text: date, className: "text-ink-4" };
  if (st.state === "now" && Math.abs(left) < 12 * H) return { text: "today", className: "text-action" };
  if (left < 0) return { text: formatDuration(left), className: "text-block" };
  const text = left < 48 * H ? `in ${formatDuration(left)}` : date;
  if (st.state === "risk") return { text, className: "text-block" };
  if (st.state === "now") return { text, className: "text-action" };
  return { text, className: left < 48 * H ? "text-warn" : "text-ink-2" };
}

function Marker({ state }: { state: TimelineStep["state"] }) {
  const base = "flex size-[18px] items-center justify-center rounded-full border-2 text-[11px] font-bold";
  if (state === "done")
    return (
      <span className={cn(base, "border-ok bg-ok text-white")}>
        <IconCheck size={11} strokeWidth={3} />
      </span>
    );
  if (state === "now") return <span className={cn(base, "border-action bg-white shadow-[0_0_0_4px_rgb(22_115_200/0.14)]")} />;
  if (state === "risk") return <span className={cn(base, "border-block bg-block-tint text-block")}>!</span>;
  return <span className={cn(base, "border-ink-6 bg-white")} />;
}

const STATE_LABEL: Record<TimelineStep["state"], string> = { done: "Done", now: "In progress", risk: "At risk", next: "Upcoming" };

function Steps({ id }: { id: string }) {
  const q = useShipmentSteps(id);
  const now = useNow(30_000);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data)
    return (
      <div className="flex flex-col gap-2 p-4">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="h-9" />
        ))}
      </div>
    );
  return (
    <ol className="m-0 list-none py-1.5 pl-0">
      {q.data.map((s) => {
        const w = stepWhen(s, now);
        return (
          <li key={s.key} className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-3 px-[18px] py-[9px] transition-colors hover:bg-subtle md:grid-cols-[22px_minmax(0,1fr)_auto_auto]">
            <Marker state={s.state} />
            <span className="min-w-0">
              <span className={cn("font-medium", s.state === "risk" ? "text-block-ink" : s.state === "next" ? "text-ink-3" : s.state === "done" ? "text-ink-2" : "text-ink")}>{s.title}</span>
              <span className="sr-only"> · {STATE_LABEL[s.state]}</span>
              <span className="block truncate text-[12.5px] text-ink-4">{s.note}</span>
            </span>
            <span className="rounded-md bg-canvas px-2 py-0.5 text-[12px] text-ink-2 max-md:hidden">{s.who}</span>
            <span className={cn("mono min-w-[84px] text-right text-[12.5px]", w.className)} suppressHydrationWarning>
              {w.text}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function ago(iso: string, now: number) {
  const ms = now - Date.parse(iso);
  if (ms < 24 * H) return formatTime(iso);
  return formatDate(iso);
}

function Messages({ id }: { id: string }) {
  const q = useShipmentMessages(id);
  const now = useNow(60_000);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="m-4 h-40" />;
  if (q.data.length === 0) return <EmptyState title="No messages yet">Emails and WhatsApp messages about this shipment land here once they are linked.</EmptyState>;
  return (
    <ul className="m-0 list-none p-0">
      {q.data.map((m) => (
        <li key={m.id}>
          <Link href={`/inbox?thread=${m.thread_id}`} className="flex gap-3 border-t border-canvas px-[18px] py-3 text-ink transition-colors first:border-t-0 hover:bg-subtle hover:text-ink">
            <span className={cn("mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full", m.channel === "whatsapp" ? "bg-ok-tint text-ok-ink" : "bg-action-tint text-action")} aria-label={m.channel === "whatsapp" ? "WhatsApp" : "Email"} role="img">
              {m.channel === "whatsapp" ? <IconChat size={14} /> : <IconMail size={14} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className={cn("truncate text-[13px]", m.unread ? "font-semibold" : "font-medium")}>{m.from}</span>
                <span className="mono shrink-0 text-[12px] text-ink-4" suppressHydrationWarning>
                  {ago(m.at, now)}
                </span>
              </span>
              <span className="block truncate text-[13px] text-ink-2">
                {m.unread && <span className="mr-1.5 inline-block size-[7px] rounded-full bg-action align-middle" aria-label="Unread" role="img" />}
                {m.subject}
              </span>
              <span className="block truncate text-[12.5px] text-ink-4">{m.snippet}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Containers({ file }: { file: ShipmentDetail }) {
  if (file.containers.length === 0) return <EmptyState title="No containers yet">Container numbers arrive with the booking release from the carrier.</EmptyState>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse text-[13px]">
        <thead>
          <tr className="bg-subtle text-left text-[12px] text-ink-4">
            <th className="px-[18px] py-2 font-normal">Container</th>
            <th className="px-2 py-2 font-normal">Type</th>
            <th className="px-2 py-2 font-normal">Seal</th>
            <th className="px-2 py-2 text-right font-normal">VGM</th>
            <th className="px-[18px] py-2 text-right font-normal">Status</th>
          </tr>
        </thead>
        <tbody>
          {file.containers.map((c) => (
            <tr key={c.number} className="border-t border-canvas">
              <td className="mono px-[18px] py-2.5 font-medium">{c.number}</td>
              <td className="px-2 py-2.5 text-ink-2">{c.type}</td>
              <td className="mono px-2 py-2.5 text-ink-3">{c.seal ?? "Not stated"}</td>
              <td className="mono px-2 py-2.5 text-right text-ink-3">{c.vgm ? `${c.vgm.value} ${c.vgm.unit}` : "Not stated"}</td>
              <td className="px-[18px] py-2.5 text-right text-ink-2">{c.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Tasks({ id }: { id: string }) {
  const q = useShipmentTasks(id);
  const setDone = useSetTaskDone(id);
  const now = useNow(60_000);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="m-4 h-40" />;
  if (q.data.length === 0) return <EmptyState title="No tasks">Nothing for your team on this shipment right now.</EmptyState>;
  return (
    <ul className="m-0 list-none py-1 pl-0">
      {q.data.map((t) => {
        const left = Date.parse(t.due_at) - now;
        return (
          <li key={t.id} className="flex items-center gap-3 px-[18px] py-2 transition-colors hover:bg-subtle">
            <input
              id={t.id}
              type="checkbox"
              checked={t.done}
              onChange={(e) => setDone.mutate({ taskId: t.id, done: e.target.checked })}
              className="size-4 shrink-0 accent-[#16a34a] max-md:size-5"
            />
            <label htmlFor={t.id} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5 py-1">
              <span className={cn("text-[13px]", t.done ? "text-ink-4 line-through" : "text-ink")}>{t.title}</span>
              {t.suggested_by_ai && !t.done && <AiLabel>Suggested by AI</AiLabel>}
            </label>
            <span className={cn("mono shrink-0 text-[12px]", t.done ? "text-ink-4" : left < 0 ? "text-block" : left < 24 * H ? "text-warn" : "text-ink-3")} suppressHydrationWarning>
              {t.done ? "Done" : left < 0 ? formatDuration(left) : left < 48 * H ? `in ${formatDuration(left)}` : formatDate(t.due_at)}
            </span>
            <PersonAvatar initials={t.assignee.initials} name={t.assignee.name} />
          </li>
        );
      })}
    </ul>
  );
}

type Tab = "timeline" | "messages" | "containers" | "tasks";

export function PlanCard({ file }: { file: ShipmentDetail }) {
  const [tab, setTab] = useState<Tab>("timeline");
  return (
    <section aria-label="Plan" className="min-w-0 flex-[3_1_520px] animate-up overflow-hidden rounded-card border border-hairline [animation-delay:0.15s]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-[18px] py-3">
        <h2 className="m-0 text-[15px] font-semibold">Plan &amp; cut-offs</h2>
        <Segmented<Tab>
          label="Plan views"
          value={tab}
          onChange={setTab}
          items={[
            { key: "timeline", label: "Timeline" },
            { key: "messages", label: "Messages", count: file.counts.messages },
            { key: "containers", label: "Containers", count: file.containers.length },
            { key: "tasks", label: "Tasks", count: file.counts.tasks_open },
          ]}
        />
      </div>
      <div role="tabpanel" aria-label={tab}>
        {tab === "timeline" && <Steps id={file.id} />}
        {tab === "messages" && <Messages id={file.id} />}
        {tab === "containers" && <Containers file={file} />}
        {tab === "tasks" && <Tasks id={file.id} />}
      </div>
    </section>
  );
}
