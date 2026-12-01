"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useInboxThreads, type InboxFilter } from "@/lib/api/inbox";
import { PageHeader } from "@/components/shell/panel";
import { Segmented, Skeleton } from "@/components/ui/primitives";
import { ThreadList } from "./thread-list";
import { ThreadDetailPane } from "./thread-detail";

const FILTERS: { key: InboxFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "email", label: "Email" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "needs_action", label: "Needs action" },
];

/**
 * Inbox: thread list + conversation + context. `?thread=<id>` deep-links a thread.
 * Below 900px it is list → detail: the list shows without a thread param, the detail (with a back link) with one.
 */
export function InboxScreen() {
  const params = useSearchParams();
  const threadParam = params.get("thread");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const list = useInboxThreads(filter);
  const selectedId = threadParam ?? list.data?.items[0]?.id ?? null;
  const stats = list.data?.stats;

  return (
    <>
      <PageHeader
        title="Inbox"
        meta={stats ? `All channels · ${stats.new} new · ${stats.auto_filed} auto-filed` : undefined}
        actions={<Segmented label="Channel" items={FILTERS} value={filter} onChange={setFilter} className={threadParam ? "max-shell:hidden" : undefined} />}
      />
      <div className="flex min-h-0 flex-1">
        <ThreadList
          rows={list.data?.items}
          loading={list.isLoading}
          error={list.isError ? list.error : null}
          onRetry={() => list.refetch()}
          selectedId={selectedId}
          explicit={!!threadParam}
          className={threadParam ? "max-shell:hidden" : undefined}
        />
        <ThreadDetailPane key={selectedId ?? "none"} id={selectedId} className={threadParam ? undefined : "max-shell:hidden"} />
      </div>
    </>
  );
}

export function InboxFallback() {
  return (
    <>
      <PageHeader title="Inbox" />
      <div className="flex flex-col gap-2 p-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px]" />)}
      </div>
    </>
  );
}
