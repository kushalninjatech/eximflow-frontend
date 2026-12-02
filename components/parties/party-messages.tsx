"use client";

// PTY-03j Messages — the communication log with this party (email and WhatsApp, both directions), and a composer
// addressed to their contacts (preferred channel first). Sending follows the inbox's approval rules.
import Link from "next/link";
import { useMemo } from "react";
import { Avatar, ButtonLink, EmptyState, Skeleton } from "@/components/ui";
import { IconArrowDown, IconArrowUp, IconMail, IconChat, IconPaperclip, IconSend } from "@/components/ui/icons";
import { DateText, ErrorPanel } from "@/components/patterns";
import { useInfiniteOp } from "@/lib/api/core/hooks";
import { isApiError } from "@/lib/api/core/errors";
import { usePermission } from "@/lib/permissions";
import type { PartyDetail } from "@/lib/api/parties";
import { reachableChannels, sortContacts } from "@/lib/api/parties/logic";
import { Section, usePartiesT } from "./shared";

export function PartyMessages({ party: p }: { party: PartyDetail }) {
  const t = usePartiesT();
  const canSend = usePermission("trade:write");
  const log = useInfiniteOp("list_communication_log", { query: { subject_type: "party", subject_id: p.id } }, { limit: 20 });
  const recipients = useMemo(() => sortContacts(p.contacts).filter((c) => reachableChannels(c).length > 0), [p.contacts]);
  const unavailable = log.query.error && isApiError(log.query.error) && log.query.error.code === "mock_missing";

  return (
    <div className="flex flex-col gap-5">
      <Section
        title={t("messages.write")}
        description={t("messages.writeHelp")}
        actions={
          canSend &&
          !p.archived_at && (
            <ButtonLink size="sm" variant="primary" href={`/inbox?compose=1&party_id=${p.id}`} icon={<IconSend size={13} />}>
              {t("messages.compose")}
            </ButtonLink>
          )
        }
      >
        {recipients.length === 0 ? (
          <p className="m-0 px-4 py-3.5 text-[13px] text-ink-4 md:px-5">
            {t("messages.noRecipients")}{" "}
            <Link href={`/parties/${p.id}?tab=contacts`} className="text-action hover:underline">
              {t("contacts.add")}
            </Link>
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-wrap gap-2 p-4 md:px-5">
            {recipients.map((c) => {
              const ch = c.preferred_channel && c.preferred_channel !== "portal" ? c.preferred_channel : reachableChannels(c)[0];
              return (
                <li key={c.id}>
                  <Link
                    href={`/inbox?compose=1&party_id=${p.id}&contact_id=${c.id}&channel=${ch}`}
                    className="flex h-9 items-center gap-2 rounded-full border border-hairline bg-panel pe-3 ps-1 text-[13px] text-ink-2 hover:bg-subtle hover:text-ink max-md:h-11"
                  >
                    <Avatar name={c.name} size="sm" outside />
                    <span dir="auto">{c.name}</span>
                    <span className="text-[11.5px] text-ink-4">{t(`channels.${ch}`)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Section>

      <Section title={t("messages.log")}>
        {log.query.isLoading ? (
          <div className="flex flex-col gap-2 p-4">
            <Skeleton className="h-14" />
            <Skeleton className="h-14" />
          </div>
        ) : unavailable ? (
          <EmptyState compact drawing="inbox" title={t("messages.emptyTitle")}>
            {t("messages.emptyBody")}
          </EmptyState>
        ) : log.query.error ? (
          <div className="p-4">
            <ErrorPanel error={log.query.error} onRetry={() => void log.query.refetch()} compact />
          </div>
        ) : log.items.length === 0 ? (
          <EmptyState compact drawing="inbox" title={t("messages.emptyTitle")}>
            {t("messages.emptyBody")}
          </EmptyState>
        ) : (
          <ol className="m-0 flex list-none flex-col divide-y divide-line-soft p-0">
            {log.items.map((m) => (
              <li key={m.id}>
                <Link href={m.thread_id ? `/inbox?thread=${m.thread_id}` : "/inbox"} className="flex gap-3 px-4 py-3 hover:bg-hover md:px-5">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-subtle text-ink-3" aria-hidden="true">
                    {m.channel === "whatsapp" ? <IconChat size={14} /> : <IconMail size={14} />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="flex min-w-0 items-center gap-2 text-[13px]">
                      <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-4">
                        {m.direction === "inbound" ? <IconArrowDown size={11} /> : <IconArrowUp size={11} />}
                        {m.direction === "inbound" ? t("messages.received") : t("messages.sent")}
                      </span>
                      <span className="truncate font-medium text-ink">{m.subject ?? m.from_name ?? t(`channels.${m.channel}`)}</span>
                      {m.attachment_count > 0 && (
                        <span className="inline-flex shrink-0 items-center gap-0.5 text-[11.5px] text-ink-4">
                          <IconPaperclip size={11} aria-hidden="true" />
                          {m.attachment_count}
                        </span>
                      )}
                      <DateText value={m.at} mode="relative" className="ms-auto shrink-0 text-[12px] text-ink-4" />
                    </span>
                    <span className="line-clamp-2 text-[12.5px] text-ink-3">{m.preview}</span>
                    {m.direction === "outbound" && m.status_label && <span className="text-[11.5px] text-ink-4">{m.status_label}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        )}
        {log.hasMore && (
          <div className="border-t border-line-soft p-2 text-center">
            <button type="button" onClick={() => void log.loadMore()} className="h-9 rounded-control px-3 text-[13px] text-action hover:bg-hover max-md:h-11">
              {t("messages.more")}
            </button>
          </div>
        )}
      </Section>
    </div>
  );
}
