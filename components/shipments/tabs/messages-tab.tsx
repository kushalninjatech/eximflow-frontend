"use client";

// SHP-03l Messages — everything said about this shipment, newest first: channel, direction, who, subject and
// preview, attachments, delivery status, and the thread in the Inbox. Compose opens the shared composer in the
// Inbox pre-addressed to the buyer; what it sends goes through Approvals per the workspace's policy.
import Link from "next/link";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/cn";
import { ButtonLink, EmptyState, IconArrowDown, IconArrowUp, IconChat, IconMail, IconPaperclip, Tooltip } from "@/components/ui";
import { formatDateTime, formatRelative } from "@/lib/format";
import { relatedHref, useShipmentMessages, useShipmentPeople } from "@/lib/api/shipments";
import { useShipT } from "../i18n";
import { useShipmentRecord } from "../record/context";
import { Section, SectionState, TabTitle } from "./section";

export function MessagesTab() {
  const t = useShipT();
  const ctx = useShipmentRecord();
  const log = useShipmentMessages(ctx.id);
  const people = useShipmentPeople();
  const items = log.items ?? [];
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasMore, loadMore } = log;

  // Load more as the end of the log scrolls into view.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadMore(), { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore]);

  const compose = `/inbox?compose=1&subject_type=shipment&subject_id=${encodeURIComponent(ctx.id)}&party_id=${encodeURIComponent(ctx.detail.customer_id)}`;

  return (
    <div className="flex flex-col gap-4" data-screen="SHP-03l">
      <TabTitle screen="SHP-03l">{t("record.tabs.messages")}</TabTitle>
      <Section
        title={t("messages.title")}
        count={items.length || undefined}
        description={t("messages.description")}
        actions={
          !ctx.readOnly ? (
            <ButtonLink href={compose} size="sm" variant="action">
              {t("messages.compose")}
            </ButtonLink>
          ) : undefined
        }
      >
        <SectionState loading={log.query.isLoading} error={log.query.error} onRetry={() => log.query.refetch()} rows={5} />
        {!log.query.isLoading && items.length === 0 && <EmptyState compact drawing="inbox" title={t("messages.empty")}>{t("messages.emptyBody")}</EmptyState>}
        <ol className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
          {items.map((m) => {
            const outbound = m.direction === "outbound";
            const failed = m.status === "failed";
            return (
              <li key={m.id} className="flex items-start gap-3 py-3">
                <span aria-hidden="true" className={cn("relative mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full", outbound ? "bg-action-tint text-action" : "bg-subtle text-ink-3")}>
                  {m.channel === "whatsapp" ? <IconChat size={15} /> : <IconMail size={15} />}
                  <span className="absolute -bottom-0.5 -end-0.5 flex size-3.5 items-center justify-center rounded-full bg-panel text-ink-4 shadow-raise">{outbound ? <IconArrowUp size={9} /> : <IconArrowDown size={9} />}</span>
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="truncate text-[13px] font-medium text-ink">
                      <span className="sr-only">{outbound ? t("messages.sent") : t("messages.received")} · {m.channel === "whatsapp" ? t("messages.whatsapp") : t("messages.email")} · </span>
                      {outbound ? (people.nameOf(m.sent_by) ?? t("messages.you")) : (m.from_name ?? m.from_address ?? t("messages.unknownSender"))}
                    </span>
                    <Tooltip content={formatDateTime(m.at, { zone: true })}>
                      <time suppressHydrationWarning dateTime={m.at} tabIndex={0} className="shrink-0 rounded-sm text-[12px] tabular-nums text-ink-4">
                        {formatRelative(m.at)}
                      </time>
                    </Tooltip>
                  </div>
                  {m.subject && <div className="truncate text-[13px] text-ink-2">{m.subject}</div>}
                  <p className="m-0 line-clamp-2 text-[12.5px] leading-5 text-ink-4">{m.preview}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                    {m.attachment_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-ink-4">
                        <IconPaperclip size={12} />
                        {t("messages.attachments", { count: m.attachment_count })}
                      </span>
                    )}
                    {m.status && <span className={cn(failed ? "font-medium text-block-ink" : m.status === "scheduled" || m.status === "queued" ? "text-warn-ink" : "text-ink-4")}>{m.status_label}</span>}
                    {m.thread_id && (
                      <Link href={relatedHref.inboxThread(m.thread_id)} className="hit-y text-action hover:underline">
                        {t("messages.openThread")}
                      </Link>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
        <div ref={sentinel} aria-hidden="true" />
        {log.isLoadingMore && <p className="m-0 py-2 text-center text-[12.5px] text-ink-4">{t("messages.loading")}</p>}
      </Section>
    </div>
  );
}
