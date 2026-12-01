"use client";

import Link from "next/link";
import { useApproveActions, type AnswerBlock, type Citation, type DraftedActionStatus } from "@/lib/api/purser/legacy";
import { errorMessage } from "@/lib/api/core/errors";
import { formatDuration, formatTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/button";
import { IconCheck } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";

export function UserBubble({ text }: { text: string }) {
  return (
    <div className="max-w-[min(560px,100%)] animate-up self-end whitespace-pre-line rounded-[14px_14px_4px_14px] bg-canvas px-3.5 py-[11px] text-[14px]">
      {text}
    </div>
  );
}

/** One assistant answer. `live` = still streaming (caret on the trailing text, inline approvals off). */
export function Answer({ blocks, conversationId, live, stopped }: { blocks: AnswerBlock[]; conversationId: string | null; live?: boolean; stopped?: boolean }) {
  return (
    <div className="flex animate-up flex-col gap-3">
      {blocks.map((b, i) => {
        const last = i === blocks.length - 1;
        switch (b.type) {
          case "text":
            return (
              <p key={i} className="m-0 whitespace-pre-line text-[14px] leading-[1.6] text-[#2a3546]">
                {b.text}
                {live && last && <span aria-hidden="true" className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-ai-blue" />}
              </p>
            );
          case "risks":
            return <RiskCards key={i} items={b.items} />;
          case "actions":
            return <DraftedActions key={i} block={b} conversationId={conversationId} live={live} />;
          case "table":
            return <AnswerTable key={i} block={b} />;
          case "note":
            return (
              <p key={i} className="m-0 text-[12px] text-ink-4" suppressHydrationWarning>
                {b.text}
                {b.at && ` · ${formatTime(b.at)}`}
              </p>
            );
          case "sources":
            return <Sources key={i} items={b.items} />;
        }
      })}
      {stopped && <p className="m-0 text-[12px] italic text-ink-4">Stopped. Ask again to get the full answer.</p>}
    </div>
  );
}

function RiskCards({ items }: { items: Extract<AnswerBlock, { type: "risks" }>["items"] }) {
  const now = useNow(30_000);
  return (
    <ul className="m-0 flex list-none flex-col gap-3 p-0">
      {items.map((r) => (
        <li key={r.ref}>
          <Link
            href={r.href}
            className="lift flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-card border border-hairline bg-white px-3.5 py-3 text-ink hover:text-ink"
          >
            <span className="flex min-w-0 flex-col gap-[3px]">
              <span>
                <span className="mono font-medium">{r.ref}</span> <span className="text-[13px] text-ink-4">· {r.who}</span>
              </span>
              <span className="text-[13px] text-ink-3">{r.why}</span>
            </span>
            <span className="flex flex-col items-end gap-0.5">
              <span className="mono text-[15px] font-medium text-block" suppressHydrationWarning>{formatDuration(Date.parse(r.due_at) - now)}</span>
              <span className="text-[12px] text-ink-4">{r.what}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

const STATUS_LABEL: Record<DraftedActionStatus, string> = { needs_approval: "Needs approval", sent: "Sent", scheduled: "Scheduled" };

function DraftedActions({ block, conversationId, live }: { block: Extract<AnswerBlock, { type: "actions" }>; conversationId: string | null; live?: boolean }) {
  const approve = useApproveActions(conversationId ?? "");
  const toast = useToast();
  const pendingIds = block.items.filter((it) => it.status === "needs_approval" && it.approval_id).map((it) => it.approval_id!);
  const allSent = pendingIds.length === 0 && block.items.some((it) => it.status === "sent");
  const count = pendingIds.length;

  return (
    <div className="overflow-hidden rounded-card border border-hairline" aria-label="Drafted actions" role="group">
      <ul className="m-0 list-none p-0">
        {block.items.map((it, i) => {
          const ok = it.status !== "needs_approval";
          return (
            <li key={i} className="flex items-start gap-3 border-t border-canvas px-3.5 py-3 first:border-t-0">
              <span
                aria-hidden="true"
                className={cn("mt-px flex size-[18px] shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white", ok ? "bg-ok" : "bg-[#f59e0b]")}
              >
                {ok ? "✓" : "!"}
              </span>
              <span className="min-w-0 flex-1">
                <span className="font-medium">{it.title}</span>
                <span className="mt-0.5 block text-[12.5px] text-ink-4">{it.detail}</span>
              </span>
              <span className={cn("whitespace-nowrap text-[12px] font-medium", ok ? "text-ok-ink" : "text-warn-ink")}>{STATUS_LABEL[it.status]}</span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center gap-2 border-t border-line-soft bg-subtle px-3.5 py-3">
        {allSent ? (
          <span className="flex items-center gap-1.5 text-[13px] font-medium text-ok-ink">
            <IconCheck size={14} /> {block.sent_note ?? "Sent"}
          </span>
        ) : count === 0 ? (
          <span className="text-[13px] text-ink-3">Nothing needs approval.</span>
        ) : (
          <>
            {block.approve_label && (
              <Button
                variant="action"
                disabled={live || !conversationId || approve.isPending}
                onClick={() =>
                  approve.mutate(pendingIds, {
                    onSuccess: () => toast("Sent for you"),
                    onError: (e) => toast(errorMessage(e), { tone: "block" }),
                  })
                }
                className="max-md:h-10"
              >
                {approve.isPending ? "Sending…" : block.approve_label}
              </Button>
            )}
            <ButtonLink href="/approvals" variant="secondary" className="max-md:h-10">
              {block.approve_label ? "Review drafts" : "Review in Approvals"}
            </ButtonLink>
            <span className="text-[12.5px] text-ink-4">
              {count === 1 ? "1 draft is waiting in Approvals" : `${count} drafts are waiting in Approvals`} · nothing is sent until you approve
            </span>
          </>
        )}
      </div>
    </div>
  );
}

function AnswerTable({ block }: { block: Extract<AnswerBlock, { type: "table" }> }) {
  return (
    <div className="overflow-x-auto rounded-card border border-hairline">
      <table className="w-full min-w-[480px] border-collapse text-[13px]">
        <thead>
          <tr className="bg-subtle text-left text-[12px] text-ink-4">
            {block.columns.map((c, i) => (
              <th key={c} scope="col" className={cn("px-3.5 py-2 font-medium", block.numeric?.[i] && "text-right")}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {block.rows.map((r, ri) => (
            <tr key={ri} className="border-t border-canvas">
              {r.cells.map((cell, ci) => (
                <td key={ci} className={cn("px-3.5 py-2.5 align-top", block.numeric?.[ci] && "mono whitespace-nowrap text-right", ci === 0 && "font-medium")}>
                  {ci === 0 && r.href ? <Link href={r.href} className={cn(/^[A-Z]{2,}[-/]/.test(cell) && "mono")}>{cell}</Link> : cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Sources({ items }: { items: Citation[] }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="mr-0.5 text-[12px] text-ink-4">Sources</span>
      {items.map((c) => (
        <Link
          key={c.href + c.label}
          href={c.href}
          className="inline-flex min-h-7 items-center rounded-[14px] border border-control bg-white px-2.5 text-[12px] text-ink-2 hover:bg-subtle hover:text-ink max-md:min-h-9"
        >
          {c.label}
        </Link>
      ))}
    </div>
  );
}
