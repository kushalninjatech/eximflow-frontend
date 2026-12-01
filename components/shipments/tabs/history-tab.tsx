"use client";

// SHP-03m History — who changed what. Status: every track change with its reason (a person) or its evidence (moved
// by the recorded facts: a milestone, a confirmed booking, an invoice…), filterable by track. Field changes: the
// shared audit trail (W-06). Activity: the shipment's timeline of events, milestones and status changes.
import { useState } from "react";
import { cn } from "@/lib/cn";
import { Button, EmptyState, IconArrowRight, Segmented, Timeline, type TimelineEvent } from "@/components/ui";
import { AiMark } from "@/components/ai";
import { HistoryList } from "@/components/patterns";
import { formatDateTime, formatRelative } from "@/lib/format";
import { useShipmentPeople, useShipmentTimeline, useShipmentTrackChanges, type Track } from "@/lib/api/shipments";
import { parseRequirement } from "@/lib/api/shipments/logic";
import { useShipLabels, useShipT } from "../i18n";
import { useShipmentRecord } from "../record/context";
import { Section, SectionState, TabTitle } from "./section";

type View = "status" | "audit" | "activity";
const TRACKS: (Track | "all")[] = ["all", "ops", "documents", "money", "regulatory", "shipment"];

function Evidence({ code }: { code: string }) {
  const L = useShipLabels();
  const r = parseRequirement(code);
  const text = r.kind === "milestone" ? L.milestone(r.code) : r.kind === "document" ? r.code : r.kind === "track" ? `${L.track(r.track)} · ${r.state === "complete" ? "" : L.state(r.track, r.state)}` : code.replace(/_/g, " ");
  return <span className="inline-flex h-5 items-center rounded-[5px] border border-hairline bg-subtle px-1.5 text-[11.5px] text-ink-3">{text}</span>;
}

function StatusChanges() {
  const t = useShipT();
  const L = useShipLabels();
  const ctx = useShipmentRecord();
  const people = useShipmentPeople();
  const [track, setTrack] = useState<Track | "all">("all");
  const changes = useShipmentTrackChanges(ctx.id, track === "all" ? undefined : [track]);
  const items = changes.items ?? [];
  return (
    <div className="flex flex-col gap-3">
      <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
        <Segmented size="sm" label={t("history.filter")} value={track} onChange={setTrack} items={TRACKS.map((k) => ({ key: k, label: k === "all" ? t("history.allTracks") : L.track(k) }))} />
      </div>
      <SectionState loading={changes.query.isLoading} error={changes.query.error} onRetry={() => changes.query.refetch()} rows={4} />
      {!changes.query.isLoading && items.length === 0 && <p className="m-0 text-[13px] text-ink-4">{t("history.noChanges")}</p>}
      <ol className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
        {items.map((c) => (
          <li key={c.id} className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-start sm:gap-4">
            <span className="w-24 shrink-0 pt-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4">{L.track(c.track)}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[13.5px]">
                <span className="text-ink-3">{L.state(c.track, c.from_state, c.from_label)}</span>
                <IconArrowRight size={12} className="text-ink-5 rtl:-scale-x-100" />
                <span className="font-medium text-ink">{L.state(c.track, c.to_state, c.to_label)}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12.5px] text-ink-3">
                {c.source === "manual" ? (
                  <>
                    <span>{c.actor_type === "ai" ? t("history.byAi") : t("history.byPerson", { name: people.nameOf(c.actor_id) ?? t("history.someone") })}</span>
                    {c.reason && <span className="text-ink-2">· “{c.reason}”</span>}
                  </>
                ) : (
                  <>
                    <span>{t("history.derived")}</span>
                    {c.evidence.map((e) => (
                      <Evidence key={e} code={e} />
                    ))}
                  </>
                )}
              </div>
            </div>
            <time suppressHydrationWarning dateTime={c.at} title={formatDateTime(c.at, { zone: true })} className="shrink-0 text-[12px] tabular-nums text-ink-4">
              {formatRelative(c.at)}
            </time>
          </li>
        ))}
      </ol>
      {changes.hasMore && (
        <Button size="sm" variant="ghost" className="self-start" onClick={() => changes.loadMore()} loading={changes.isLoadingMore}>
          {t("tasks.more")}
        </Button>
      )}
    </div>
  );
}

function Activity() {
  const t = useShipT();
  const ctx = useShipmentRecord();
  const tl = useShipmentTimeline(ctx.id);
  const events: TimelineEvent[] = (tl.data?.items ?? []).map((i, n) => ({
    id: `${i.at}-${n}`,
    at: i.at,
    title: i.label,
    ai: i.actor_type === "ai",
    tone: i.kind === "track" ? "info" : i.kind === "milestone" ? "ok" : undefined,
  }));
  return (
    <>
      <SectionState loading={tl.isLoading} error={tl.error} onRetry={() => tl.refetch()} rows={5} />
      {!tl.isLoading && events.length === 0 && <EmptyState compact title={t("history.noActivity")} />}
      {events.length > 0 && <Timeline events={events} />}
    </>
  );
}

export function HistoryTab() {
  const t = useShipT();
  const ctx = useShipmentRecord();
  const [view, setView] = useState<View>("status");
  return (
    <div className="flex flex-col gap-4" data-screen="SHP-03m">
      <TabTitle screen="SHP-03m">{t("record.tabs.history")}</TabTitle>
      <Section
        title={t("history.title")}
        actions={
          <Segmented
            label={t("history.view")}
            value={view}
            onChange={setView}
            items={[
              { key: "status", label: t("history.status") },
              { key: "audit", label: t("history.audit") },
              { key: "activity", label: t("history.activity") },
            ]}
          />
        }
      >
        <div className={cn(view !== "status" && "hidden")}>{view === "status" && <StatusChanges />}</div>
        {view === "audit" && <HistoryList subject={{ type: "shipment", id: ctx.id }} />}
        {view === "activity" && <Activity />}
        <p className="m-0 mt-3 inline-flex items-center gap-1.5 border-t border-hairline pt-2 text-[12px] text-ink-4">
          <AiMark size={11} />
          {t("history.aiNote")}
        </p>
      </Section>
    </div>
  );
}
