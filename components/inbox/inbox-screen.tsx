"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import {
  DEFAULT_INBOX_PREFERENCE,
  useInboxThreads,
  useInboxViewPreference,
  useSaveInboxViewPreference,
  type InboxFilter,
  type InboxGroupBy,
  type InboxView,
} from "@/lib/api/inbox/legacy";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/use-now";
import { PageHeader } from "@/components/shell/panel";
import { SearchField } from "@/components/search/find";
import { EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { ViewTabs, type ViewKey } from "@/components/views";
import { searchThreads } from "./filter";
import { ThreadList } from "./thread-list";
import { ThreadDetailPane } from "./thread-detail";
import { InboxBoard, InboxCalendar, InboxTimeline } from "./views";

const FILTERS: { key: InboxFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "email", label: "Email" },
  { key: "whatsapp", label: "WhatsApp" },
  { key: "needs_action", label: "Needs action" },
];

const VIEWS: InboxView[] = ["list", "board", "timeline", "calendar"];
const GROUPS: { key: InboxGroupBy; label: string }[] = [
  { key: "status", label: "Status" },
  { key: "channel", label: "Channel" },
];

/**
 * Inbox: List (thread list + conversation + context), Board, Timeline and Calendar over the same threads.
 * `?thread=<id>` deep-links a thread and always shows it in the List view.
 * Below 900px the List view is list → detail: the list shows without a thread param, the detail (with a back link) with one.
 */
export function InboxScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const threadParam = params.get("thread");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const [query, setQuery] = useState("");
  const list = useInboxThreads(filter);
  const pref = useInboxViewPreference();
  const savePref = useSaveInboxViewPreference();
  const now = useNow(60_000);

  const p = pref.data ?? DEFAULT_INBOX_PREFERENCE;
  // A linked thread opens in the List view, whatever view was last used.
  const view: InboxView = threadParam ? "list" : p.view;
  const rows = list.data ? searchThreads(list.data.items, query) : undefined;
  const selectedId = threadParam ?? rows?.[0]?.id ?? null;
  const stats = list.data?.stats;
  const detailOpen = view === "list" && !!threadParam;

  const pickView = (v: ViewKey) => {
    savePref.mutate({ ...p, view: v as InboxView });
    if (threadParam && v !== "list") router.replace(pathname, { scroll: false });
  };

  const searchEmpty = !!query.trim() && rows?.length === 0;

  return (
    <>
      <PageHeader
        title="Inbox"
        meta={stats ? `All channels · ${stats.new} new · ${stats.auto_filed} auto-filed` : undefined}
        actions={<Segmented label="Channel" items={FILTERS} value={filter} onChange={setFilter} className={detailOpen ? "max-shell:hidden" : undefined} />}
      />
      <div className={cn("flex flex-wrap items-center gap-2.5 border-b border-line-soft px-4 py-2.5 md:px-6", detailOpen && "max-shell:hidden")}>
        <ViewTabs views={VIEWS} value={view} onChange={pickView} label="Inbox view" />
        {view === "board" && (
          <Segmented label="Group threads by" items={GROUPS} value={p.group_by} onChange={(g) => savePref.mutate({ ...p, group_by: g })} className="max-md:order-last" />
        )}
        <SearchField value={query} onChange={setQuery} placeholder="Search sender, subject or reference" label="Search threads" className="w-full md:ml-auto md:w-[300px]" />
      </div>

      {view === "list" ? (
        <div className="flex min-h-0 flex-1">
          <ThreadList
            rows={rows}
            loading={list.isLoading}
            error={list.isError ? list.error : null}
            onRetry={() => list.refetch()}
            selectedId={selectedId}
            explicit={!!threadParam}
            emptyText={searchEmpty ? `Nothing matches “${query.trim()}”` : undefined}
            className={threadParam ? "max-shell:hidden" : undefined}
          />
          <ThreadDetailPane key={selectedId ?? "none"} id={selectedId} className={threadParam ? undefined : "max-shell:hidden"} />
        </div>
      ) : (
        <div className="flex w-full min-w-0 flex-col gap-4 px-4 pb-10 pt-4 md:px-6 md:pt-5">
          {list.isError ? (
            <ErrorState error={list.error} onRetry={() => list.refetch()} />
          ) : !rows ? (
            <Skeleton className="h-[360px] rounded-card" />
          ) : searchEmpty ? (
            <EmptyState title={`Nothing matches “${query.trim()}”`}>Search looks at the sender, the subject and the linked shipment or order.</EmptyState>
          ) : view === "board" ? (
            <InboxBoard rows={rows} groupBy={p.group_by} now={now} />
          ) : view === "timeline" ? (
            <InboxTimeline rows={rows} now={now} />
          ) : (
            <InboxCalendar rows={rows} now={now} />
          )}
        </div>
      )}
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
