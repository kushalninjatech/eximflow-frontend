"use client";

import { useMemo } from "react";
import { needsDecisions, reviewMoveRefusal, useMoveDocument, type DocumentSummary, type DocumentsViewPreference, type ManualReviewStatus, type ReviewStatus } from "@/lib/api/documents/legacy";
import { Board, type BoardColumn } from "@/components/views";
import { Dot } from "@/components/ui/primitives";
import { FindingsPill, ReviewStatus as ReviewLabel, sourceLine } from "./status";
import { byShipment, byStatus } from "./views";

const getId = (d: DocumentSummary) => d.id;
const getLabel = (d: DocumentSummary) => `${d.title} · ${d.shipment_ref}`;
const href = (d: DocumentSummary) => `/documents/${d.id}`;

function DocCard({ d, showStatus }: { d: DocumentSummary; showStatus: boolean }) {
  const decide = needsDecisions(d);
  return (
    <>
      <span className="flex flex-col gap-0.5">
        <span className="text-[13.5px] font-medium leading-[1.35]">{d.title}</span>
        <span className="truncate text-[12.5px] text-ink-4">
          <span className="mono">{d.shipment_ref}</span> · {d.customer}
        </span>
      </span>
      <span className="truncate text-[12.5px] text-ink-3">{sourceLine(d)}</span>
      {showStatus && <ReviewLabel doc={d} />}
      <span className="flex flex-wrap items-center justify-between gap-2">
        <FindingsPill doc={d} />
        {decide && <span className="text-[12.5px] font-medium text-action">Open review →</span>}
      </span>
    </>
  );
}

/** Board grouped by review status (a person's own moves only) or by shipment (fixed). */
export function DocumentsBoard({ rows, groupBy }: { rows: DocumentSummary[]; groupBy: DocumentsViewPreference["group_by"] }) {
  const mover = useMoveDocument();
  const { mutateAsync } = mover;
  const columns = useMemo<BoardColumn<DocumentSummary>[]>(
    () =>
      groupBy === "status"
        ? byStatus(rows).map((c) => ({ key: c.key, label: c.label, items: c.items, glyph: <Dot tone={c.tone} /> }))
        : byShipment(rows).map((c) => ({ key: c.key, label: c.label, items: c.items })),
    [rows, groupBy],
  );
  const move = useMemo(
    () => ({
      check: (d: DocumentSummary, _from: string, to: string) => reviewMoveRefusal(d, to as ReviewStatus),
      onMove: (d: DocumentSummary, _from: string, to: string) => mutateAsync({ id: d.id, review: to as ManualReviewStatus }),
    }),
    [mutateAsync],
  );

  return groupBy === "status" ? (
    <Board
      label="Documents board"
      columns={columns}
      getId={getId}
      getLabel={getLabel}
      href={href}
      renderCard={(d) => <DocCard d={d} showStatus={false} />}
      move={move}
      emptyText="No documents"
    />
  ) : (
    <Board
      label="Documents board"
      columns={columns}
      getId={getId}
      getLabel={getLabel}
      href={href}
      renderCard={(d) => <DocCard d={d} showStatus />}
      lockedReason="A document belongs to the shipment it was sent for. Group by status to move documents between review stages."
      emptyText="No documents"
    />
  );
}
