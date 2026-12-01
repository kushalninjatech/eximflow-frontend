"use client";

import Link from "next/link";
import { useState } from "react";
import { useDocuments, type DocumentListFilter } from "@/lib/api/documents";
import { cn } from "@/lib/cn";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { ButtonLink } from "@/components/ui/button";
import { IconDoc } from "@/components/ui/icons";
import { Confidence, EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { ExtractionLabel, FindingsPill, ReviewStatus, receivedLabel, sourceLine } from "./status";

const FILTERS: { key: DocumentListFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "needs_review", label: "Needs review" },
  { key: "correction_requested", label: "Correction requested" },
  { key: "checked", label: "Checked" },
];

const COLS = "grid-cols-[1.6fr_1.3fr_1.2fr_.9fr_.9fr_1fr_.9fr]";

export function DocumentsScreen() {
  const [filter, setFilter] = useState<DocumentListFilter>("all");
  const all = useDocuments("all");
  const list = useDocuments(filter);
  const rows = list.data?.items;
  const total = all.data?.items.length;
  const open = all.data?.items.filter((d) => d.review === "needs_review").length;

  return (
    <>
      <PageHeader
        title="Documents"
        meta={total !== undefined ? `${total} documents · ${open} need review` : undefined}
        actions={<ButtonLink href="/inbox" variant="secondary">Open inbox</ButtonLink>}
      />
      <PageBody className="gap-4">
        <div className="flex animate-up flex-wrap items-center justify-between gap-2">
          <Segmented label="Filter documents" items={FILTERS} value={filter} onChange={setFilter} />
          <span className="text-[12.5px] text-ink-4 max-md:hidden">Read by AI, checked against your shipment records</span>
        </div>

        <section aria-label="Documents" className="animate-up overflow-hidden rounded-card border border-hairline" style={{ animationDelay: "0.06s" }}>
          {list.isError ? (
            <ErrorState error={list.error} onRetry={() => list.refetch()} />
          ) : list.isLoading && !rows ? (
            <div className="flex flex-col gap-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : rows && rows.length === 0 ? (
            <EmptyState title="No documents here">Documents that arrive by email, WhatsApp or upload show up here once they are read.</EmptyState>
          ) : (
            <>
              <div className="hidden overflow-x-auto shell:block">
                <div role="table" aria-label="Documents" className="min-w-[1040px]">
                  <div role="row" className={cn("grid gap-4 bg-subtle px-4 py-[9px] text-[12px] text-ink-4", COLS)}>
                    {["Document", "Shipment", "Source", "Received", "Reading", "Findings", "Lowest confidence"].map((h) => (
                      <span role="columnheader" key={h}>{h}</span>
                    ))}
                  </div>
                  {rows?.map((d, i) => (
                    <div
                      role="row"
                      key={d.id}
                      className={cn("relative grid animate-up items-center gap-4 border-t border-canvas px-4 py-3 transition-colors hover:bg-subtle", COLS)}
                      style={{ animationDelay: `${0.08 + i * 0.04}s` }}
                    >
                      <span role="cell" className="flex min-w-0 items-center gap-2.5">
                        <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-control bg-canvas text-ink-3"><IconDoc size={15} /></span>
                        <span className="min-w-0">
                          <Link href={`/documents/${d.id}`} className="block truncate font-medium text-ink after:absolute after:inset-0 hover:text-ink">
                            {d.title}
                          </Link>
                          <ReviewStatus doc={d} />
                        </span>
                      </span>
                      <span role="cell" className="min-w-0">
                        <Link href={`/shipments/${d.shipment_ref}`} className="mono relative z-10 text-[13px] font-medium">{d.shipment_ref}</Link>
                        <span className="block truncate text-[12.5px] text-ink-4">{d.customer}</span>
                      </span>
                      <span role="cell" className="min-w-0 truncate text-[13px] text-ink-2">{sourceLine(d)}</span>
                      <span role="cell" className="mono text-[12.5px] text-ink-3" suppressHydrationWarning>{receivedLabel(d.received_at)}</span>
                      <span role="cell"><ExtractionLabel doc={d} /></span>
                      <span role="cell"><FindingsPill doc={d} /></span>
                      <span role="cell">{d.lowest_confidence === null ? <span className="text-[12.5px] text-ink-4">Not stated</span> : <Confidence value={d.lowest_confidence} />}</span>
                    </div>
                  ))}
                </div>
              </div>

              <ul className="m-0 flex list-none flex-col p-0 shell:hidden">
                {rows?.map((d) => (
                  <li key={d.id} className="relative flex flex-col gap-2 border-t border-canvas px-4 py-3.5 first:border-t-0 hover:bg-subtle">
                    <span className="flex items-start justify-between gap-2">
                      <Link href={`/documents/${d.id}`} className="font-medium text-ink after:absolute after:inset-0 hover:text-ink">{d.title}</Link>
                      <FindingsPill doc={d} />
                    </span>
                    <span className="text-[13px] text-ink-3">
                      <Link href={`/shipments/${d.shipment_ref}`} className="mono relative z-10 inline-flex min-h-11 items-center">{d.shipment_ref}</Link> · {d.customer}
                    </span>
                    <span className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-ink-4">
                      <span>{sourceLine(d)} · <span suppressHydrationWarning>{receivedLabel(d.received_at)}</span></span>
                      <ExtractionLabel doc={d} />
                    </span>
                    <span className="flex items-center justify-between gap-2">
                      <ReviewStatus doc={d} />
                      {d.lowest_confidence !== null && <Confidence value={d.lowest_confidence} />}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      </PageBody>
    </>
  );
}
