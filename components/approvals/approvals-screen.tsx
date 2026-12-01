"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, errorMessage } from "@/lib/api/core";
import {
  DEFAULT_VIEW_PREFERENCE,
  FILTERS,
  matchesFilter,
  matchesSearch,
  nextAfter,
  useApproval,
  useApprovals,
  useApprovalsViewPreference,
  useApprove,
  useReject,
  useSaveApprovalsViewPreference,
  type Approval,
  type ApprovalEdits,
  type ApprovalFilter,
  type ApprovalsView,
} from "@/lib/api/approvals/legacy";
import { useApprovalLimits, useUsers } from "@/lib/api/settings";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/use-now";
import { SearchField } from "@/components/search/find";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { Button, ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { useToast, useToastOffset } from "@/components/ui/toast";
import { ViewTabs } from "@/components/views";
import { ApprovalDetail, chosenOption, ctaLabel } from "./approval-detail";
import { ApprovalQueue } from "./approval-queue";
import { ApprovalsBoard, ApprovalsCalendar, ApprovalsTimeline } from "./approval-views";
import { RejectDialog } from "./reject-dialog";
import { useHotkeys } from "./use-hotkeys";

function setUrlId(id: string | null) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("id", id);
  else url.searchParams.delete("id");
  window.history.replaceState(null, "", url.pathname + url.search);
}

export function ApprovalsScreen() {
  const params = useSearchParams();
  const urlId = params.get("id");
  const [filter, setFilter] = useState<ApprovalFilter>("all");
  const [query, setQuery] = useState("");
  // A deep link to one approval (?id=) always opens the list, whatever view was saved.
  const [forceList, setForceList] = useState(() => !!urlId);
  const prefQuery = useApprovalsViewPreference();
  const savePref = useSaveApprovalsViewPreference();
  const pref = prefQuery.data ?? DEFAULT_VIEW_PREFERENCE;
  const view: ApprovalsView = forceList ? "list" : pref.view;
  const users = useUsers();
  const limits = useApprovalLimits();
  const [edits, setEdits] = useState<Record<string, ApprovalEdits | undefined>>({});
  const [allow, setAllow] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const now = useNow(30_000);
  const toast = useToast();
  useToastOffset("9.5rem");
  const detailRef = useRef<HTMLElement>(null);
  const editorRef = useRef<HTMLTextAreaElement | HTMLInputElement>(null);

  const queue = useApprovals();
  const approve = useApprove();
  const reject = useReject();

  const items = queue.data?.items ?? [];
  const visible = items.filter((a) => matchesFilter(a, filter) && matchesSearch(a, query));
  const inQueue = urlId ? items.find((a) => a.id === urlId) : undefined;
  const single = useApproval(urlId, !!queue.data && !inQueue);
  const linkedMissing = !!urlId && !inQueue && single.error instanceof ApiError && single.error.status === 404;
  const selected: Approval | undefined = inQueue ?? (urlId && single.data ? single.data : undefined) ?? (urlId && !linkedMissing && single.isLoading ? undefined : visible[0]);
  const isPending = selected?.status === "pending";

  useEffect(() => {
    if (editing) editorRef.current?.focus();
  }, [editing]);

  const select = (id: string | null, scroll = false) => {
    setEditing(false);
    setUrlId(id);
    if (scroll && window.matchMedia("(max-width: 899px)").matches) {
      requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  };

  const move = (dir: 1 | -1) => {
    if (visible.length === 0) return;
    const i = selected ? visible.findIndex((a) => a.id === selected.id) : -1;
    const j = i < 0 ? 0 : (i + dir + visible.length) % visible.length;
    select(visible[j].id);
  };

  const doApprove = () => {
    if (!selected || !isPending || approve.isPending) return;
    const a = selected;
    const next = nextAfter(visible, a.id);
    const e = edits[a.id];
    const allowSimilar = !!allow[a.id];
    // Move on at once, like the design; come back if it fails.
    select(next);
    approve.mutate(
      { id: a.id, input: { edits: e, allow_similar: allowSimilar || undefined } },
      {
        onSuccess: () => {
          if (a.payload.kind === "quotes") {
            toast(`Booking request sent for you · ${a.payload.options[chosenOption(a, e)]?.name ?? ""}`);
          } else {
            toast(allowSimilar ? `Sent for you · similar messages to ${a.target.short_name} will go without asking` : `Sent for you · ${a.target.short_name}`);
          }
        },
        onError: (err) => {
          toast(errorMessage(err), { tone: "block" });
          select(a.id);
        },
      },
    );
  };

  const doReject = (reason: string) => {
    if (!selected) return;
    const a = selected;
    const next = nextAfter(visible, a.id);
    reject.mutate(
      { id: a.id, reason },
      {
        onSuccess: () => {
          setRejecting(false);
          toast(`Rejected · ${a.automation} will learn from your reason`, { tone: "info" });
          select(next);
        },
        onError: (err) => toast(errorMessage(err), { tone: "block" }),
      },
    );
  };

  const doEdit = () => {
    if (!selected || !isPending) return;
    if (selected.payload.kind === "quotes") {
      detailRef.current?.querySelector<HTMLInputElement>("input[type=radio]:checked")?.focus();
    } else {
      setEditing((v) => !v);
    }
  };

  // J/K/E/⌘↵ belong to the list; on the board Space and the arrows move cards instead.
  useHotkeys({ "mod+enter": doApprove, e: doEdit, j: () => move(1), k: () => move(-1) }, !rejecting && view === "list");

  const setView = (v: ApprovalsView) => {
    setForceList(false);
    savePref.mutate({ ...pref, view: v });
  };
  /** Clicking an item in any other view opens it in the list. */
  const openInList = (a: Approval) => {
    setView("list");
    select(a.id, true);
  };

  const left = items.length;

  return (
    <>
      <PageHeader
        title="Approvals"
        meta={queue.data ? `${left} waiting · ${queue.data.auto_approved_today} auto-approved today` : undefined}
        actions={<Segmented label="Filter approvals" items={FILTERS.map((f) => ({ ...f, count: f.key === "all" ? undefined : items.filter((a) => matchesFilter(a, f.key)).length }))} value={filter} onChange={(f) => { setFilter(f); const first = items.find((a) => matchesFilter(a, f) && matchesSearch(a, query)); select(first?.id ?? null); }} className="max-shell:hidden" />}
      />

      <div className="flex flex-wrap items-center gap-2 border-b border-line-soft px-4 py-2 md:px-6">
        <ViewTabs views={["list", "board", "timeline", "calendar"]} value={view} onChange={(v) => setView(v as ApprovalsView)} label="Approvals view" />
        <SearchField value={query} onChange={setQuery} label="Search approvals" placeholder="Search title, recipient, shipment" className="w-full sm:ml-auto sm:w-[280px]" />
      </div>

      {queue.isError ? (
        <ErrorState error={queue.error} onRetry={() => queue.refetch()} />
      ) : queue.data && items.length === 0 && !urlId ? (
        <EmptyState title="All caught up" className="flex-1 justify-center">
          New suggestions from your automations land here. {queue.data.auto_approved_today} were approved automatically today.
          <div className="mt-3">
            <ButtonLink href="/automations" size="sm">Review automations</ButtonLink>
          </div>
        </EmptyState>
      ) : view !== "list" ? (
        <PageBody width="full" className="pb-28 shell:pb-10">
          {!queue.data ? (
            <Skeleton className="h-64" />
          ) : visible.length === 0 && query ? (
            <EmptyState title={`Nothing matches “${query}”`}>
              Search looks at the title, the recipient and the shipment ref.
              <div className="mt-3">
                <Button size="sm" onClick={() => setQuery("")}>Clear search</Button>
              </div>
            </EmptyState>
          ) : view === "board" ? (
            <ApprovalsBoard
              items={visible}
              users={users.data?.items ?? []}
              limits={limits.data ?? []}
              group={pref.board_group_by}
              onGroup={(g) => savePref.mutate({ ...pref, board_group_by: g })}
              now={now}
              onOpen={openInList}
            />
          ) : view === "timeline" ? (
            <ApprovalsTimeline items={visible} now={now} onOpen={openInList} />
          ) : (
            <ApprovalsCalendar items={visible} now={now} onOpen={openInList} />
          )}
        </PageBody>
      ) : (
        <div className="flex flex-1 flex-col shell:flex-row">
          <ApprovalQueue items={visible} loading={queue.isLoading} selectedId={selected?.id ?? null} now={now} onPick={(id) => select(id, true)} />

          <section ref={detailRef} aria-label="Detail" className="flex min-w-0 flex-1 scroll-mt-2 flex-col gap-[18px] px-4 pb-[150px] pt-[18px] shell:px-7 shell:pb-5 shell:pt-6">
            {linkedMissing ? (
              <EmptyState title="This approval doesn’t exist">
                It may have been removed. Pick another item from the queue.
              </EmptyState>
            ) : !selected ? (
              queue.isLoading || single.isLoading ? (
                <DetailSkeleton />
              ) : (
                <EmptyState title={query ? `Nothing matches “${query}”` : "Nothing in this view"}>
                  {query ? "Search looks at the title, the recipient and the shipment ref. Press Esc in the search to clear it." : "Switch the filter to see other suggestions."}
                </EmptyState>
              )
            ) : (
              <>
                <ApprovalDetail
                  key={selected.id}
                  approval={selected}
                  now={now}
                  editing={editing}
                  onEditing={setEditing}
                  edits={edits[selected.id]}
                  onEdits={(e) => setEdits((m) => ({ ...m, [selected.id]: e }))}
                  allow={!!allow[selected.id]}
                  onAllow={(on) => setAllow((m) => ({ ...m, [selected.id]: on }))}
                  editorRef={editorRef}
                />
                {isPending && (
                  <ActionBar
                    cta={ctaLabel(selected, edits[selected.id])}
                    busy={approve.isPending}
                    editing={editing}
                    canEdit
                    onApprove={doApprove}
                    onEdit={doEdit}
                    onSkip={() => move(1)}
                    onReject={() => setRejecting(true)}
                  />
                )}
              </>
            )}
          </section>
        </div>
      )}

      {selected && (
        <RejectDialog
          open={rejecting}
          title={selected.title}
          automation={selected.automation}
          pending={reject.isPending}
          onClose={() => setRejecting(false)}
          onReject={doReject}
        />
      )}
    </>
  );
}

function ActionBar({
  cta,
  busy,
  editing,
  canEdit,
  onApprove,
  onEdit,
  onSkip,
  onReject,
}: {
  cta: string;
  busy: boolean;
  editing: boolean;
  canEdit: boolean;
  onApprove: () => void;
  onEdit: () => void;
  onSkip: () => void;
  onReject: () => void;
}) {
  const btn = "press inline-flex h-11 items-center justify-center whitespace-nowrap rounded-[9px] px-3.5 shell:h-[38px]";
  return (
    <div
      role="toolbar"
      aria-label="Decide"
      className="fixed inset-x-3 bottom-[76px] z-50 flex items-center gap-2 overflow-x-auto rounded-[14px] bg-ink p-2 text-[#e4e4e7] shadow-[0_20px_40px_-12px_rgb(24_24_27/0.45)] shell:sticky shell:inset-x-auto shell:bottom-5 shell:mt-auto shell:self-center"
    >
      <button type="button" onClick={onApprove} disabled={busy} aria-keyshortcuts="Meta+Enter Control+Enter" className={cn(btn, "flex-1 bg-gradient-to-r from-action to-ai-blue px-4 font-medium text-white hover:from-action-hover disabled:opacity-60 shell:flex-none")}>
        {busy ? "Sending…" : cta}
        <span className="mono ml-1.5 text-[11px] opacity-75 max-shell:hidden" aria-hidden="true">⌘↵</span>
      </button>
      {canEdit && (
        <button type="button" onClick={onEdit} aria-pressed={editing} aria-keyshortcuts="E" className={cn(btn, "bg-[#2a3546] hover:bg-[#334155]")}>
          {editing ? "Done" : "Edit"}
          <span className="mono ml-1 text-[11px] opacity-60 max-shell:hidden" aria-hidden="true">E</span>
        </button>
      )}
      <button type="button" onClick={onSkip} aria-keyshortcuts="J" className={cn(btn, "bg-[#2a3546] hover:bg-[#334155] max-shell:hidden")}>
        Skip
        <span className="mono ml-1 text-[11px] opacity-60" aria-hidden="true">J</span>
      </button>
      <button type="button" onClick={onReject} className={cn(btn, "text-[#fca5a5] hover:bg-[#2a3546]")}>
        Reject
      </button>
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-14 w-2/3" />
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5">
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
        <Skeleton className="h-24" />
      </div>
      <Skeleton className="h-56" />
    </div>
  );
}
