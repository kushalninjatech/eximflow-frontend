"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { useApproveReminder, useReminders, useSnoozeReminder, type PaymentReminder } from "@/lib/api/payments/legacy";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { AiMark, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

const CHANNEL = {
  email: { label: "Email", className: "bg-action-tint text-action" },
  whatsapp: { label: "WhatsApp", className: "bg-ok-tint text-ok-ink" },
} as const;

function useApproveFlow() {
  const approve = useApproveReminder();
  const toast = useToast();
  const router = useRouter();
  return {
    pending: approve.isPending,
    run: (reminder: PaymentReminder, edits?: { body: string }, done?: () => void) =>
      approve.mutate(
        { reminder, edits },
        {
          onSuccess: () => {
            done?.();
            toast(`Approved · reminder to ${reminder.to.split(" · ")[0]} is queued to send`, {
              action: { label: "Open Approvals", onClick: () => router.push(`/approvals?id=${reminder.approval_id}`) },
            });
          },
          onError: (e) => toast(errorMessage(e), { tone: "block" }),
        },
      ),
  };
}

function EditDialog({ reminder, onClose }: { reminder: PaymentReminder; onClose: () => void }) {
  const [body, setBody] = useState(reminder.body);
  const flow = useApproveFlow();
  const empty = !body.trim();
  return (
    <Dialog open onClose={onClose} title={`Edit reminder · ${reminder.to}`}>
      <form
        className="flex flex-col gap-3 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!empty) flow.run(reminder, { body }, onClose);
        }}
      >
        <p className="m-0 text-[12.5px] text-ink-4">{reminder.why}</p>
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Message · {CHANNEL[reminder.channel].label}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={7}
            aria-invalid={empty}
            className="rounded-control border border-control px-3 py-2 text-[13.5px] leading-[1.55] text-ink outline-none focus:border-action"
          />
        </label>
        {empty && <p role="alert" className="m-0 text-[12.5px] text-block-ink">The reminder can’t be empty.</p>}
        <p className="m-0 text-[12px] text-ink-4">Your edits are kept with the approval so future drafts learn your tone.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={empty || flow.pending}>{flow.pending ? "Approving…" : "Approve & send"}</Button>
        </div>
      </form>
    </Dialog>
  );
}

function ReminderCard({ r, onEdit }: { r: PaymentReminder; onEdit: () => void }) {
  const flow = useApproveFlow();
  const snooze = useSnoozeReminder();
  const toast = useToast();
  const ch = CHANNEL[r.channel];
  return (
    <article aria-label={`Reminder to ${r.to}`} className={cn("flex flex-col gap-2 rounded-[10px] border border-hairline px-3 py-2.5", r.status === "snoozed" && "opacity-60")}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[13px] font-medium">{r.to}</span>
        <span className={cn("rounded px-[7px] py-0.5 text-[10.5px] font-semibold", ch.className)}>{ch.label}</span>
      </div>
      <div className="text-[12px] text-ink-4">{r.why}</div>
      <div className="whitespace-pre-line rounded-control bg-subtle px-2.5 py-2 text-[13px] leading-[1.55] text-ink-2">{r.body}</div>
      {r.status === "ready" ? (
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="primary" disabled={flow.pending} onClick={() => flow.run(r)} className="max-shell:h-11">
            {flow.pending ? "Approving…" : "Approve & send"}
          </Button>
          <Button size="sm" onClick={onEdit} className="max-shell:h-11">Edit</Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={snooze.isPending}
            className="max-shell:h-11"
            onClick={() =>
              snooze.mutate(
                { id: r.id, days: 3 },
                { onSuccess: (z) => toast(`Snoozed until ${formatDate(z.snoozed_until!, { weekday: "long" })}`, { tone: "info" }), onError: (e) => toast(errorMessage(e), { tone: "block" }) },
              )
            }
          >
            Wait 3 days
          </Button>
        </div>
      ) : r.status === "approved" ? (
        <span className="text-[12.5px] font-medium text-ok-ink">
          Approved{r.edited ? " with your edits" : ""} · sending, then watching for the payment ·{" "}
          <Link href={`/approvals?id=${r.approval_id}`} className="font-medium">View in Approvals</Link>
        </span>
      ) : (
        <span className="text-[12.5px] font-medium text-ink-4">Snoozed until {formatDate(r.snoozed_until!, { weekday: "long" })}</span>
      )}
    </article>
  );
}

export function Reminders() {
  const q = useReminders();
  const [editing, setEditing] = useState<PaymentReminder | null>(null);
  const ready = q.data?.filter((r) => r.status === "ready").length ?? 0;
  return (
    <section aria-label="Reminders drafted" className="min-w-0 animate-up rounded-card bg-ai-full p-px" style={{ animationDelay: "0.2s" }}>
      <div className="flex flex-col gap-2.5 rounded-[11px] bg-white px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 className="m-0 flex items-center gap-2 text-[14px] font-semibold">
            <AiMark size={18} className="bg-gradient-to-br from-ai-cyan to-ai-coral" />
            {q.data ? `${ready} payment ${ready === 1 ? "reminder" : "reminders"} ready to send` : "Payment reminders"}
          </h2>
          <span className="text-[12px] text-ink-4">Drafted by Collections · nothing is sent until you approve</span>
        </div>
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data ? (
          [0, 1, 2].map((i) => <Skeleton key={i} className="h-[150px] rounded-[10px]" />)
        ) : q.data.length === 0 ? (
          <EmptyState title="No reminders to send">When an invoice runs late, a reminder is drafted here for you to approve.</EmptyState>
        ) : (
          q.data.map((r) => <ReminderCard key={r.id} r={r} onEdit={() => setEditing(r)} />)
        )}
      </div>
      {editing && <EditDialog reminder={editing} onClose={() => setEditing(null)} />}
    </section>
  );
}
