"use client";

import { useMemo, useState } from "react";
import {
  DEFAULT_DOCUMENTS_PREFERENCE,
  matchesDocument,
  useDocuments,
  useSaveViewPreference,
  useViewPreference,
  type DocumentListFilter,
  type DocumentsViewPreference,
} from "@/lib/api/documents/legacy";
import { useNow } from "@/lib/use-now";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { SearchField } from "@/components/search/find";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { Calendar, Timeline, ViewTabs, type ViewKey } from "@/components/views";
import { DocumentsBoard } from "./documents-board";
import { DocumentsList } from "./documents-list";
import { calendarEvents, timelineRows } from "./views";

const FILTERS: { key: DocumentListFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "needs_review", label: "Needs review" },
  { key: "correction_requested", label: "Correction requested" },
  { key: "checked", label: "Checked" },
];
const VIEWS: ViewKey[] = ["list", "board", "timeline", "calendar"];
const GROUPS: { key: DocumentsViewPreference["group_by"]; label: string }[] = [
  { key: "status", label: "By status" },
  { key: "shipment", label: "By shipment" },
];

export function DocumentsScreen() {
  const [filter, setFilter] = useState<DocumentListFilter>("all");
  const [query, setQuery] = useState("");
  const all = useDocuments("all");
  const pref = useViewPreference().data ?? DEFAULT_DOCUMENTS_PREFERENCE;
  const savePref = useSaveViewPreference();
  const now = useNow(60_000);

  const items = all.data?.items;
  const rows = useMemo(() => items?.filter((d) => (filter === "all" || d.review === filter) && matchesDocument(d, query)), [items, filter, query]);
  const total = items?.length;
  const open = items?.filter((d) => d.review === "needs_review").length;
  const view = pref.view;
  const setPref = (p: Partial<DocumentsViewPreference>) => savePref.mutate({ ...pref, ...p });

  return (
    <>
      <PageHeader
        title="Documents"
        meta={total !== undefined ? `${total} documents · ${open} need review` : undefined}
        actions={<ButtonLink href="/inbox" variant="secondary">Open inbox</ButtonLink>}
      />
      <PageBody className="gap-4">
        <div className="flex animate-up flex-wrap items-center justify-between gap-2">
          <ViewTabs label="Documents view" views={VIEWS} value={view} onChange={(v) => setPref({ view: v as DocumentsViewPreference["view"] })} />
          <SearchField value={query} onChange={setQuery} label="Search documents" placeholder="Search type, shipment, source" className="w-full md:w-[280px]" />
        </div>
        <div className="flex animate-up flex-wrap items-center justify-between gap-x-3 gap-y-2">
          <Segmented label="Filter documents" items={FILTERS} value={filter} onChange={setFilter} />
          {view === "board" ? (
            <Segmented label="Group board" items={GROUPS} value={pref.group_by} onChange={(group_by) => setPref({ group_by })} />
          ) : (
            <span className="text-[12.5px] text-ink-4 max-md:hidden">Read by AI, checked against your shipment records</span>
          )}
        </div>

        {all.isError ? (
          <ErrorState error={all.error} onRetry={() => all.refetch()} />
        ) : !rows ? (
          <div className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState title={query ? "No documents match" : "No documents here"} className="rounded-card border border-hairline">
            {query ? `Nothing matches “${query}”. Search by document type, shipment reference or who sent it.` : "Documents that arrive by email, WhatsApp or upload show up here once they are read."}
          </EmptyState>
        ) : view === "board" ? (
          <DocumentsBoard rows={rows} groupBy={pref.group_by} />
        ) : view === "timeline" ? (
          <Timeline
            label="Documents timeline"
            rows={timelineRows(rows, now)}
            now={now}
            rowLabel="Document"
            defaultZoom="2w"
            legend={[
              { tone: "soft", label: "Reading" },
              { tone: "warn", label: "Waiting on review" },
              { tone: "block", label: "Blocking findings open" },
              { tone: "action", label: "Correction requested" },
              { tone: "ok", label: "Checked" },
              { tone: "block", label: "Cut-off within 24 h", mark: true },
              { tone: "info", label: "Cut-off", mark: true },
            ]}
          />
        ) : view === "calendar" ? (
          <Calendar label="Documents calendar" events={calendarEvents(rows, now)} now={now} caption="Received documents and the shipment cut-offs they matter for" />
        ) : (
          <DocumentsList rows={rows} />
        )}
      </PageBody>
    </>
  );
}
