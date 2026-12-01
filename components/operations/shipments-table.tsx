"use client";

import Link from "next/link";
import type { OperationsView, ShipmentRow } from "@/lib/api/operations";
import { formatDuration } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { toneText } from "@/lib/tone";
import { cn } from "@/lib/cn";
import { Avatar, DocPips, EmptyState, RouteBar, Segmented, Skeleton, StatusLabel, Tag } from "@/components/ui/primitives";
import { ButtonLink } from "@/components/ui/button";

const COLS = "grid-cols-[1.5fr_1.4fr_1.6fr_.9fr_1fr_.8fr_.9fr_40px]";

export function ShipmentsTable({
  rows,
  loading,
  views,
  view,
  onView,
}: {
  rows?: ShipmentRow[];
  loading: boolean;
  views: { key: OperationsView; label: string; count: number }[];
  view: OperationsView;
  onView: (v: OperationsView) => void;
}) {
  const now = useNow(30_000);
  return (
    <section aria-label="Shipments" className="animate-up overflow-hidden rounded-card border border-hairline" style={{ animationDelay: "0.25s" }}>
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-line-soft px-4 py-3">
        <Segmented label="Views" items={views.map((v) => ({ key: v.key, label: v.label, count: v.count }))} value={view} onChange={onView} />
        <div className="flex gap-1.5">
          <ButtonLink href="/shipments" variant="dashed" size="sm">+ Filter</ButtonLink>
          <ButtonLink href="/shipments" variant="secondary" size="sm">Display</ButtonLink>
        </div>
      </div>

      {loading && !rows ? (
        <div className="flex flex-col gap-2 p-4">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : rows && rows.length === 0 ? (
        <EmptyState title="Nothing here right now">Shipments that match this view will show up here.</EmptyState>
      ) : (
        <>
          {/* table ≥ 900px */}
          <div className="hidden overflow-x-auto shell:block">
            <div className="min-w-[1120px]" role="table" aria-label="Shipments">
              <div role="row" className={cn("grid gap-4 bg-subtle px-4 py-[9px] text-[12px] text-ink-4", COLS)}>
                {["Shipment", "Cargo", "Route", "Stage", "Next deadline", "Docs", "Waiting on", ""].map((h, i) => (
                  <span role="columnheader" key={i}>{h}</span>
                ))}
              </div>
              {rows?.map((r, i) => {
                const ms = Date.parse(r.next_deadline.at) - now;
                return (
                  <Link
                    role="row"
                    key={r.id}
                    href={`/shipments/${r.id}`}
                    className={cn("grid animate-up items-center gap-4 border-t border-canvas px-4 py-3 text-ink transition-colors hover:bg-subtle hover:text-ink", COLS)}
                    style={{ animationDelay: `${0.3 + i * 0.04}s` }}
                  >
                    <span role="cell" className="min-w-0">
                      <span className="mono text-[13px] font-medium">{r.ref}</span>
                      <span className="block truncate text-[12.5px] text-ink-4">{r.customer}</span>
                    </span>
                    <span role="cell" className="min-w-0">
                      <span className="block truncate text-[13px]">{r.cargo}</span>
                      <Tag>{r.cargo_tag}</Tag>
                    </span>
                    <span role="cell"><RouteBar pol={r.pol} pod={r.pod} progress={r.progress} /></span>
                    <span role="cell"><StatusLabel tone={r.stage_tone}>{r.stage_label}</StatusLabel></span>
                    <span role="cell">
                      <span className={cn("mono text-[13px]", toneText[r.next_deadline.tone])} suppressHydrationWarning>{formatDuration(ms)}</span>
                      <span className="block text-[12px] text-ink-4">{r.next_deadline.label}</span>
                    </span>
                    <span role="cell"><DocPips pips={r.doc_pips} label={`${r.docs_done}/${r.docs_total}`} /></span>
                    <span role="cell" className="text-[12.5px] text-ink-2">{r.waiting_on}</span>
                    <span role="cell"><Avatar initials={r.owner_initials} /></span>
                  </Link>
                );
              })}
            </div>
          </div>

          {/* cards < 900px */}
          <ul className="m-0 flex list-none flex-col p-0 shell:hidden">
            {rows?.map((r) => {
              const ms = Date.parse(r.next_deadline.at) - now;
              return (
                <li key={r.id}>
                  <Link href={`/shipments/${r.id}`} className="flex flex-col gap-2.5 border-t border-canvas px-4 py-3.5 text-ink hover:bg-subtle hover:text-ink">
                    <span className="flex justify-between gap-2">
                      <span className="mono font-medium">{r.ref}</span>
                      <StatusLabel tone={r.stage_tone}>{r.stage_label}</StatusLabel>
                    </span>
                    <span className="text-[13px] text-ink-3">{r.customer} · {r.cargo}</span>
                    <RouteBar pol={r.pol} pod={r.pod} progress={r.progress} />
                    <span className="flex justify-between text-[12.5px]">
                      <span className="text-ink-4">{r.next_deadline.label}</span>
                      <span className={cn("mono", toneText[r.next_deadline.tone])} suppressHydrationWarning>{formatDuration(ms)}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
