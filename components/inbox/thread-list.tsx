"use client";

import Link from "next/link";
import type { ThreadRow } from "@/lib/api/inbox/legacy";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/cn";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { ChannelChip, TagPill } from "./parts";

export function ThreadList({
  rows,
  loading,
  error,
  onRetry,
  selectedId,
  explicit,
  emptyText,
  className,
}: {
  rows?: ThreadRow[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  selectedId: string | null;
  /** The selection came from the URL. Otherwise it is the desktop default and is not shown on phones (list-only view). */
  explicit?: boolean;
  /** Shown instead of the default empty state, e.g. when a search matches nothing. */
  emptyText?: string;
  className?: string;
}) {
  return (
    <section aria-label="Threads" className={cn("w-full min-w-0 shrink-0 bg-sunken shell:w-[340px] shell:border-r shell:border-line-soft min-[1240px]:w-[380px]", className)}>
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : loading && !rows ? (
        <div className="flex flex-col gap-2 p-4">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-[74px]" />)}
        </div>
      ) : rows && rows.length === 0 ? (
        emptyText ? (
          <EmptyState title={emptyText}>Search looks at the sender, the subject and the linked shipment or order.</EmptyState>
        ) : (
          <EmptyState title="No messages here">Messages in this view show up here as they arrive.</EmptyState>
        )
      ) : (
        <ul className="m-0 list-none p-0">
          {rows?.map((t, i) => {
            const on = t.id === selectedId;
            return (
              <li key={t.id}>
                <Link
                  href={`/inbox?thread=${encodeURIComponent(t.id)}`}
                  scroll={false}
                  aria-current={on && explicit ? "true" : undefined}
                  className={cn(
                    "flex w-full animate-up flex-col gap-[5px] border-b border-l-[3px] border-b-canvas py-3 pl-[13px] pr-4 text-ink transition-colors hover:bg-subtle hover:text-ink",
                    on ? (explicit ? "border-l-action bg-white" : "border-l-transparent shell:border-l-action shell:bg-white") : "border-l-transparent",
                  )}
                  style={{ animationDelay: `${i * 0.04}s` }}
                >
                  <span className="flex w-full justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <ChannelChip channel={t.channel} />
                      <span className={cn("truncate", t.unread ? "font-semibold" : "font-medium")}>
                        {t.from}
                        {t.unread && <span className="sr-only"> (unread)</span>}
                      </span>
                    </span>
                    <span className="mono shrink-0 text-[11.5px] text-ink-4" suppressHydrationWarning>{formatTime(t.last_at)}</span>
                  </span>
                  <span className="truncate text-[13px] text-ink-2">{t.subject}</span>
                  <span className="flex flex-wrap gap-1.5">
                    <TagPill kind={t.tag.kind}>{t.tag.label}</TagPill>
                    <span className="mono pt-px text-[11.5px] text-ink-4">{t.link?.label ?? (t.unlinked_label ? "new" : "Needs linking")}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
