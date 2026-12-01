"use client";

import Link from "next/link";
import type { ConversationSummary } from "@/lib/api/purser";
import { cn } from "@/lib/cn";
import { ErrorState, Skeleton } from "@/components/ui/primitives";
import { IconPlus } from "@/components/ui/icons";
import { groupConversations } from "./group";

export function ConversationList({
  items,
  loading,
  error,
  onRetry,
  activeId,
  onNavigate,
  className,
}: {
  items?: ConversationSummary[];
  loading: boolean;
  error: unknown;
  onRetry: () => void;
  activeId: string | null;
  onNavigate?: () => void;
  className?: string;
}) {
  return (
    <nav aria-label="Conversations" className={cn("flex flex-col gap-1 px-2.5 py-3.5", className)}>
      <Link
        href="/purser?c=new"
        onClick={onNavigate}
        className="press mb-2.5 flex h-[34px] items-center justify-center gap-1.5 rounded-control border border-control bg-white text-[13px] font-medium text-ink hover:bg-subtle hover:text-ink"
      >
        <IconPlus size={13} /> New conversation
      </Link>
      {error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : loading && !items ? (
        <div className="flex flex-col gap-2 px-1">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-8" />)}</div>
      ) : (
        groupConversations(items ?? []).map((g, gi) => (
          <div key={g.label}>
            <h2 className={cn("m-0 px-2 pb-1.5 text-[11.5px] font-medium text-ink-4", gi === 0 ? "pt-1.5" : "pt-2.5")}>{g.label}</h2>
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {g.items.map((c) => {
                const on = c.id === activeId;
                return (
                  <li key={c.id}>
                    <Link
                      href={`/purser?c=${encodeURIComponent(c.id)}`}
                      onClick={onNavigate}
                      aria-current={on ? "page" : undefined}
                      className={cn(
                        "flex h-[34px] items-center rounded-control px-2.5 text-[13.5px] transition-colors max-md:h-11",
                        on ? "bg-white text-ink shadow-raise hover:text-ink" : "text-ink-2 hover:bg-hover hover:text-ink",
                      )}
                    >
                      <span className="truncate">{c.title}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))
      )}
    </nav>
  );
}
