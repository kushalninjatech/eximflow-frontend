"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  inboxKeys,
  useInboxThread,
  useMarkFraud,
  useReplyDraft,
  type InboxList,
  type SuggestedAction,
  type ThreadDetail,
} from "@/lib/api/inbox/legacy";
import { errorMessage } from "@/lib/api/core/errors";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { IconAlert, IconArrowLeft, IconCheck, IconDoc } from "@/components/ui/icons";
import { AiMark, Confidence, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { Dialog } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { LinkDialog } from "./link-dialog";
import { CHANNEL_LABEL, OUT_BUBBLE, SideLabel } from "./parts";

export function ThreadDetailPane({ id, className }: { id: string | null; className?: string }) {
  const thread = useInboxThread(id);
  const qc = useQueryClient();
  const t = thread.data;

  // Opening a thread marks it read: reflect that in the cached lists.
  useEffect(() => {
    if (!t) return;
    qc.setQueriesData<InboxList>({ queryKey: inboxKeys.lists() }, (old) =>
      old ? { ...old, items: old.items.map((r) => (r.id === t.id && r.unread ? { ...r, unread: false } : r)) } : old,
    );
  }, [t, qc]);

  if (!id) {
    return (
      <section aria-label="Conversation" className={cn("min-w-0 flex-1", className)}>
        <EmptyState title="Pick a message">Choose a thread on the left to read it with its AI summary.</EmptyState>
      </section>
    );
  }

  return (
    <>
      <section aria-label="Conversation" className={cn("flex min-w-0 flex-1 flex-col gap-3.5 px-4 pb-7 pt-4 shell:px-6 shell:pt-5", className)}>
        <Link href="/inbox" scroll={false} className="-ml-1 flex min-h-11 items-center gap-1.5 self-start px-1 text-[13px] font-medium text-ink-3 hover:text-ink shell:hidden">
          <IconArrowLeft size={15} /> All messages
        </Link>
        {thread.isError ? (
          <ErrorState error={thread.error} onRetry={() => thread.refetch()} />
        ) : !t ? (
          <div className="flex flex-col gap-3" aria-busy="true">
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-32" />
            <Skeleton className="h-28 w-4/5" />
          </div>
        ) : (
          <ThreadBody t={t} />
        )}
      </section>
      {t && (
        <aside aria-label="Context" className="flex w-[300px] shrink-0 flex-col gap-4 border-l border-line-soft bg-sunken px-[18px] py-5 max-[1239px]:hidden">
          <ThreadContext t={t} />
        </aside>
      )}
    </>
  );
}

function ThreadBody({ t }: { t: ThreadDetail }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const refHref = t.link ? (t.link.kind === "shipment" ? `/shipments/${t.link.id}` : "/orders") : null;
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="m-0 text-[18px] font-semibold tracking-[-0.015em]">{t.subject}</h2>
          <div className="mt-[3px] text-[13px] text-ink-4">
            {t.from} · {CHANNEL_LABEL[t.channel]}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {refHref ? (
            <Link href={refHref} className="mono rounded-[14px] border border-control px-2.5 py-1 text-[12.5px] text-ink-2 hover:text-ink">
              {t.link!.label}
            </Link>
          ) : (
            <span className="rounded-[14px] border border-dashed border-ink-6 px-2.5 py-1 text-[12.5px] text-ink-3">{t.unlinked_label ?? "Not linked"}</span>
          )}
          <Button size="sm" variant="ghost" onClick={() => setLinkOpen(true)} className="max-md:h-9">
            {t.link ? "Change link" : "Link to…"}
          </Button>
        </div>
      </div>

      {t.security.status !== "clear" && <SecurityBanner t={t} />}

      <AiCard t={t} />

      <ol className="m-0 flex list-none flex-col gap-3.5 p-0" aria-label="Messages">
        {t.messages.map((m) => {
          const out = m.direction === "out";
          const suspicious = !out && t.security.status !== "clear";
          return (
            <li key={m.id} className={cn("flex animate-up flex-col gap-1", out ? "items-end" : "items-start")}>
              <article
                className={cn(
                  "max-w-[min(640px,100%)] whitespace-pre-line border px-3.5 py-3 text-[13.5px] leading-[1.6] text-[#2a3546]",
                  out ? cn("rounded-[12px_12px_4px_12px] border-transparent", OUT_BUBBLE[t.channel]) : "rounded-[12px_12px_12px_4px] bg-white",
                  !out && (suspicious ? "border-dashed border-block-line" : "border-hairline"),
                )}
              >
                {m.body}
              </article>
              <span className="text-[11.5px] text-ink-4" suppressHydrationWarning>
                {out ? m.sent_note ?? "Sent" : m.address ?? m.author} · {formatTime(m.at)}
              </span>
            </li>
          );
        })}
        {t.drafts.map((d) => (
          <li key={d.approval_id} className="flex animate-up flex-col items-end gap-1">
            <article className="max-w-[min(640px,100%)] whitespace-pre-line rounded-[12px_12px_4px_12px] border border-dashed border-action/40 bg-white px-3.5 py-3 text-[13.5px] leading-[1.6] text-[#2a3546]">
              <span className="mb-1.5 flex items-center gap-1.5 text-[11.5px] font-medium text-ink-3">
                <AiMark size={12} className="rounded-[4px]" /> Draft reply · not sent
              </span>
              {d.body}
            </article>
            <span className="text-[11.5px] text-ink-4">
              Waiting for approval · <Link href="/approvals">Review in Approvals</Link>
            </span>
          </li>
        ))}
      </ol>

      <div className="mt-auto flex flex-col gap-3">
        <div className="min-[1240px]:hidden">
          <div className="flex flex-col gap-4 rounded-card border border-hairline bg-sunken p-4">
            <ThreadContext t={t} />
          </div>
        </div>
        <ReplyComposer t={t} />
      </div>

      <LinkDialog thread={t} open={linkOpen} onClose={() => setLinkOpen(false)} />
    </>
  );
}

function AiCard({ t }: { t: ThreadDetail }) {
  const risky = t.security.status !== "clear";
  const [verifyOpen, setVerifyOpen] = useState(false);
  const markFraud = useMarkFraud();
  const toast = useToast();

  const run = (a: SuggestedAction) => {
    if (a.kind === "mark_fraud") {
      markFraud.mutate(t.id, {
        onSuccess: () => toast("Marked as fraud · sender blocked, nothing was changed"),
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      });
    } else if (a.kind === "verify_by_phone") {
      setVerifyOpen(true);
    }
  };

  return (
    <div className={cn("animate-up rounded-card p-px", risky ? "bg-gradient-to-r from-block to-[#f59e0b]" : "bg-ai-full")}>
      <div className="flex flex-col gap-2.5 rounded-[11px] bg-white px-3.5 py-3">
        <div className="flex items-start gap-2.5">
          <AiMark size={18} className="mt-px" />
          <p className="m-0 text-[13.5px]">
            <strong className="font-semibold">{t.summary.head}</strong> <span className="text-ink-3">{t.summary.text}</span>
          </p>
        </div>
        {t.facts.length > 0 && (
          <dl className="m-0 flex flex-wrap gap-1.5" aria-label="Extracted facts">
            {t.facts.map((f) => (
              <div key={f.key} title={`${Math.round(f.confidence * 100)}% confident`} className="flex items-baseline gap-1 rounded-md border border-hairline bg-subtle px-2 py-[3px] text-[12px]">
                <dt className="text-ink-4">{f.key}</dt>
                <dd className="mono m-0 text-ink">{f.value}</dd>
                {f.confidence < 0.9 ? (
                  <Confidence value={f.confidence} className="ml-1 text-[11px]" />
                ) : (
                  <span className="sr-only">, {Math.round(f.confidence * 100)}% confident</span>
                )}
              </div>
            ))}
          </dl>
        )}
        {t.actions.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {t.actions.map((a) =>
              a.kind === "open" ? (
                <ButtonLink key={a.id} href={a.href} variant={a.primary ? "primary" : "secondary"} size="sm" className="h-[30px] px-3 max-md:h-10">
                  {a.label}
                </ButtonLink>
              ) : (
                <Button
                  key={a.id}
                  variant={a.primary ? (a.kind === "mark_fraud" ? "danger" : "primary") : "secondary"}
                  size="sm"
                  className="h-[30px] px-3 max-md:h-10"
                  disabled={a.kind === "mark_fraud" && markFraud.isPending}
                  onClick={() => run(a)}
                >
                  {a.kind === "mark_fraud" && markFraud.isPending ? "Marking…" : a.label}
                </Button>
              ),
            )}
          </div>
        )}
      </div>
      <Dialog open={verifyOpen} onClose={() => setVerifyOpen(false)} title="Call the buyer to verify">
        <div className="flex flex-col gap-3 p-5 text-[13.5px]">
          <p className="m-0 text-ink-2">
            Use the number on the party record, never one from this email. Ask whether {t.party.name.split(" · ")[0]} really changed bank details.
          </p>
          <div className="rounded-[10px] border border-hairline bg-subtle px-3.5 py-3">
            <div className="text-[12px] text-ink-4">On file</div>
            <div className="mono mt-0.5 font-medium">{t.party.contact_on_file ?? "Not stated"}</div>
            <div className="mt-1 text-[12.5px] text-ink-4">{t.party.note}</div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <ButtonLink href="/parties" variant="secondary">Open party record</ButtonLink>
            <Button variant="primary" onClick={() => setVerifyOpen(false)}>Done</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

function SecurityBanner({ t }: { t: ThreadDetail }) {
  if (t.security.status === "fraud") {
    return (
      <div role="status" className="flex items-start gap-2.5 rounded-card border border-hairline bg-subtle px-3.5 py-3 text-[13px]">
        <IconCheck size={16} className="mt-0.5 shrink-0 text-ok" />
        <p className="m-0 text-ink-2" suppressHydrationWarning>
          <strong className="font-semibold text-ink">Marked as fraud at {formatTime(t.security.at)}.</strong> The sender is blocked. Bank details on file are unchanged and nothing was paid.
        </p>
      </div>
    );
  }
  if (t.security.status !== "held") return null;
  return (
    <div role="alert" className="rounded-card border border-block-line bg-block-tint px-3.5 py-3">
      <div className="flex items-start gap-2.5">
        <IconAlert size={16} className="mt-0.5 shrink-0 text-block" />
        <div className="min-w-0">
          <p className="m-0 text-[13.5px] font-semibold text-block-ink">Held · possible payment fraud</p>
          <p className="m-0 mt-0.5 text-[13px] text-ink-2">Not filed and not acted on. Replies are off until you decide.</p>
          <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-[12.5px]">
            {t.security.flags.map((f) => (
              <li key={f.kind} className="flex flex-wrap gap-x-1.5">
                <span className="font-semibold text-block-ink">{f.label}</span>
                <span className="text-ink-3">{f.detail}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function ThreadContext({ t }: { t: ThreadDetail }) {
  return (
    <>
      <div>
        <SideLabel>{t.link?.kind === "order" ? "Linked order" : "Linked shipment"}</SideLabel>
        {t.link ? (
          <Link
            href={t.link.kind === "shipment" ? `/shipments/${t.link.id}` : "/orders"}
            className="mt-2 block rounded-[10px] border border-hairline bg-white p-3 text-ink transition-colors hover:bg-subtle hover:text-ink"
          >
            <div className="mono font-medium">{t.link.label}</div>
            <div className="mt-0.5 text-[12.5px] text-ink-4">{t.link.line}</div>
          </Link>
        ) : (
          <div className="mt-2 rounded-[10px] border border-dashed border-ink-6 bg-white p-3">
            <div className="font-medium">{t.unlinked_label ?? "Not linked yet"}</div>
            <div className="mt-0.5 text-[12.5px] text-ink-4">Use “Link to…” to attach it to a shipment or order.</div>
          </div>
        )}
      </div>
      <div>
        <SideLabel>Party</SideLabel>
        <div className="mt-1.5 text-[13px]">{t.party.name}</div>
        <div className="mt-1 text-[12.5px] text-ink-4">{t.party.note}</div>
      </div>
      <div>
        <SideLabel>Attachments</SideLabel>
        {t.attachments.length === 0 ? (
          <div className="mt-1.5 text-[12.5px] text-ink-4">None</div>
        ) : (
          t.attachments.map((f) => (
            <Link
              key={f.id}
              href={f.document_id ? `/documents/${f.document_id}` : "/documents"}
              className="mt-2 flex items-center gap-2 rounded-control border border-hairline bg-white px-2.5 py-2 text-[12.5px] text-ink hover:bg-subtle hover:text-ink"
            >
              <IconDoc size={14} />
              <span className="min-w-0 flex-1 truncate">{f.name}</span>
              <span className="text-ink-4">{f.pages} {f.pages === 1 ? "page" : "pages"}</span>
            </Link>
          ))
        )}
      </div>
    </>
  );
}

function ReplyComposer({ t }: { t: ThreadDetail }) {
  const [text, setText] = useState("");
  const draft = useReplyDraft();
  const toast = useToast();
  const router = useRouter();
  const id = useId();
  const blocked = t.security.status !== "clear";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (blocked || draft.isPending) return;
    draft.mutate(
      { id: t.id, instruction: text },
      {
        onSuccess: () => {
          setText("");
          toast("Reply ready for approval", { action: { label: "Open Approvals", onClick: () => router.push("/approvals") } });
        },
        onError: (err) => toast(errorMessage(err), { tone: "block" }),
      },
    );
  };

  if (blocked) {
    return (
      <p className="m-0 rounded-card border border-hairline bg-subtle px-3.5 py-3 text-[13px] text-ink-3">
        Replies are off for held messages. Verify the sender on the number on file first.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="flex items-center gap-2.5 rounded-card border border-control px-3 py-2.5 focus-within:border-action">
      <label htmlFor={id} className="sr-only">Reply</label>
      <input
        id={id}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Reply, or ask AI to draft one…"
        className="min-w-0 flex-1 border-0 bg-transparent text-[13.5px] outline-none placeholder:text-ink-4"
      />
      <button type="submit" disabled={draft.isPending} className={buttonClass("action", "md", "h-8 text-[12.5px] max-md:h-10")}>
        {draft.isPending ? "Drafting…" : "Draft reply"}
      </button>
    </form>
  );
}
