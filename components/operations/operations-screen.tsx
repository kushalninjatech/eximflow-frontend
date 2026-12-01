"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  DEFAULT_OPERATIONS_PREFERENCE,
  searchRows,
  useOperationsPreference,
  useOperationsShipments,
  useOperationsSummary,
  useSaveOperationsPreference,
  type OperationsLayout,
  type OperationsView,
  type ShipmentRow,
} from "@/lib/api/operations";
import { groupShipments, useShipmentTimeline, useShipments, type ShipmentStage, type ShipmentSummary } from "@/lib/api/shipments/legacy";
import type { Tone } from "@/lib/api/core/types";
import { useNow } from "@/lib/use-now";
import { demoUser } from "@/lib/auth/session";
import { formatLongDate, greeting } from "@/lib/format";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { SearchField } from "@/components/search/find";
import { ViewTabs, type ViewKey } from "@/components/views";
import { SummaryCards } from "@/components/operations/summary-cards";
import { ShipmentsTable } from "@/components/operations/shipments-table";
import { ShipmentBoard } from "@/components/shipments/list-view";
import { ShipmentTimelineView } from "@/components/shipments/time-views";

const VIEWS: OperationsLayout[] = ["list", "board", "timeline"];
const DAY = 86_400_000;
/** Same status colours the Operations table uses, for a stage that changed after the rows loaded. */
const STAGE_TONE: Record<ShipmentStage, Tone> = { planning: "neutral", booking: "info", docs: "warn", customs: "warn", at_sea: "ok", arrived: "ok", payment: "neutral" };

export function OperationsScreen() {
  const [view, setView] = useState<OperationsView>("attention");
  const [query, setQuery] = useState("");
  const summary = useOperationsSummary();
  const rows = useOperationsShipments(view);
  const s = summary.data;
  const pref = useOperationsPreference();
  const savePref = useSaveOperationsPreference();
  const layout = (pref.data ?? DEFAULT_OPERATIONS_PREFERENCE).layout;

  // The board and timeline work on the full shipment records, through the same hooks as the Shipments page.
  const now = useNow(60_000);
  const dayStart = Math.floor(now / DAY) * DAY;
  const all = useShipments({}, "stage");
  const timeline = useShipmentTimeline({}, new Date(dayStart - 120 * DAY).toISOString(), new Date(dayStart + 180 * DAY).toISOString(), layout === "timeline");
  const byId = useMemo(() => new Map((all.data?.groups ?? []).flatMap((g) => g.items).map((x) => [x.id, x] as const)), [all.data]);

  const shown = useMemo(() => (rows.data ? searchRows(rows.data.items, query).map((r) => withLiveStage(r, byId.get(r.id))) : undefined), [rows.data, query, byId]);
  const ids = useMemo(() => new Set(shown?.map((r) => r.id)), [shown]);
  const boardGroups = useMemo(() => groupShipments([...byId.values()].filter((x) => ids.has(x.id)), "stage"), [byId, ids]);
  const timelineData = useMemo(() => (timeline.data ? { ...timeline.data, rows: timeline.data.rows.filter((r) => ids.has(r.id)) } : undefined), [timeline.data, ids]);

  const views = <Segmented label="Views" items={(s?.views ?? []).map((v) => ({ key: v.key, label: v.label, count: v.count }))} value={view} onChange={setView} />;

  return (
    <>
      <PageHeader
        title="Operations"
        crumbs={[{ label: "Operations" }, { label: "Overview" }]}
        actions={
          <>
            <ButtonLink href="/onboarding?step=import" variant="secondary" className="max-md:hidden">Import from Excel / Tally</ButtonLink>
            <ButtonLink href="/shipments?new=1" variant="primary">New shipment</ButtonLink>
          </>
        }
      />
      <PageBody className="gap-[22px]">
        <div className="flex animate-up flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[13px] text-ink-4" suppressHydrationWarning>{formatLongDate()}</div>
            <h1 className="m-0 mt-1 text-[28px] font-semibold tracking-[-0.025em]" suppressHydrationWarning>
              {greeting()}, {demoUser.name.split(" ")[0]}
            </h1>
          </div>
          {s && (
            <div className="rounded-card bg-ai-full p-px">
              <div className="flex items-center gap-3.5 rounded-[11px] bg-white py-2.5 pl-3.5 pr-3">
                <span className="flex" aria-hidden="true">
                  <span className="size-[22px] rounded-full border-2 border-white bg-gradient-to-br from-ai-cyan to-ai-blue" />
                  <span className="-ml-[7px] size-[22px] rounded-full border-2 border-white bg-gradient-to-br from-ai-blue to-ai-coral" />
                  <span className="-ml-[7px] size-[22px] rounded-full border-2 border-white bg-gradient-to-br from-ai-coral to-[#10b981]" />
                </span>
                <span className="text-[13.5px]">
                  <strong className="font-semibold">{s.overnight.tasks_done} tasks done overnight.</strong>{" "}
                  <span className="text-ink-3">{s.overnight.decisions_pending} decisions need you.</span>
                </span>
                <ButtonLink href="/approvals" variant="primary" size="sm" className="h-[30px]">Review</ButtonLink>
              </div>
            </div>
          )}
        </div>

        {summary.isError ? <ErrorState error={summary.error} onRetry={() => summary.refetch()} /> : <SummaryCards summary={s} />}

        <div className="flex animate-up flex-col gap-3 [animation-delay:0.22s]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <ViewTabs label="Layout" views={VIEWS} value={layout} onChange={(v: ViewKey) => savePref.mutate({ layout: v as OperationsLayout })} />
            <SearchField value={query} onChange={setQuery} placeholder="Ref, customer, cargo or port" label="Search shipments" className="w-[260px] max-md:w-full" />
          </div>

          {rows.isError ? (
            <ErrorState error={rows.error} onRetry={() => rows.refetch()} />
          ) : layout === "list" ? (
            <ShipmentsTable rows={shown} loading={rows.isLoading} searching={!!query.trim()} header={<div className="flex border-b border-line-soft px-4 py-3">{views}</div>} />
          ) : (
            <>
              <div className="flex">{views}</div>
              {shown && shown.length === 0 ? (
                <EmptyState title={query.trim() ? "No shipments match your search" : "Nothing here right now"}>
                  {query.trim() ? "Try a ref, customer, cargo or port code." : "Shipments that match this view will show up here."}
                </EmptyState>
              ) : layout === "board" ? (
                all.isError ? (
                  <ErrorState error={all.error} onRetry={() => all.refetch()} />
                ) : !all.data || !shown ? (
                  <Skeleton className="h-[320px] rounded-card" />
                ) : (
                  <ShipmentBoard label="Shipments board" groups={boardGroups} groupBy="stage" />
                )
              ) : timeline.isError ? (
                <ErrorState error={timeline.error} onRetry={() => timeline.refetch()} />
              ) : !timelineData || !shown ? (
                <Skeleton className="h-[320px] rounded-card" />
              ) : (
                <ShipmentTimelineView label="Shipments timeline" data={timelineData} now={now} />
              )}
            </>
          )}
        </div>
        <p className="m-0 text-[12.5px] text-ink-4">
          Showing the shipments that need a person. <Link href="/shipments">See all shipments</Link>
        </p>
      </PageBody>
    </>
  );
}


/** The Operations row with the stage the shipment has now (it may have been moved on a board since the rows loaded). */
function withLiveStage(r: ShipmentRow, live?: ShipmentSummary): ShipmentRow {
  if (!live || live.stage_label === r.stage_label) return r;
  return { ...r, stage_label: live.stage_label, stage_tone: STAGE_TONE[live.stage] };
}
