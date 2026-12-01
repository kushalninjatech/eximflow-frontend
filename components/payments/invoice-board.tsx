"use client";

import { useRef, useState } from "react";
import type { Group } from "@/lib/api/core/types";
import { COLLECTION, COLLECTION_LABEL, collectionMoveRefusal, promisedDateProblem, useSetCollectionStatus, type CollectionStatus, type InvoiceGroupBy, type InvoiceRow } from "@/lib/api/payments/legacy";
import { dueLabel } from "@/lib/api/payments/legacy/ageing";
import { sumMoney } from "@/lib/api/payments/money";
import { addDays, dayKey, formatDay } from "@/lib/dates";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { Avatar } from "@/components/ui/primitives";
import { Board, type BoardColumn } from "@/components/views";
import { BUCKET_VIS, Chip, PriorityIcon, StatusCircle, fieldClass } from "./parts";
import { shortNo } from "./invoice-views";

/** Colour = meaning: promised is good news, disputed is a problem, on hold needs watching. */
export const COLLECTION_VIS: Record<CollectionStatus, { color: string; pct: number; text: string }> = {
  open: { color: "var(--color-ink-4)", pct: 0, text: "text-ink-3" },
  reminded: { color: "var(--color-action)", pct: 50, text: "text-action" },
  promised: { color: "var(--color-ok)", pct: 75, text: "text-ok-ink" },
  disputed: { color: "var(--color-block)", pct: 100, text: "text-block-ink" },
  on_hold: { color: "var(--color-warn)", pct: 100, text: "text-warn-ink" },
};

export const LOCKED_REASON: Record<Exclude<InvoiceGroupBy, "status">, string> = {
  ageing: "Ageing follows each invoice’s due date, so it can’t be changed by dragging. Group by collection status to move invoices.",
  buyer: "The buyer comes from the invoice itself. Group by collection status to move invoices.",
  terms: "Payment terms come from the invoice and its contract. Group by collection status to move invoices.",
};

const money0 = (m: InvoiceRow["amount"]) => formatMoney(m, { decimals: 0 });

/** One line about where collecting stands, for cards and rows. */
export function collectionLine(r: InvoiceRow): string | null {
  if (r.collection_status === "promised" && r.promised_on) return `Promised for ${formatDay(r.promised_on)}`;
  if (r.collection_status === "reminded" && r.last_reminded_at) return `Reminded ${formatDate(r.last_reminded_at, { day: "numeric", month: "short" })}`;
  if (r.collection_status === "disputed") return "Disputed";
  if (r.collection_status === "on_hold") return "On hold";
  return null;
}

function Card({ r, now, groupBy }: { r: InvoiceRow; now: number; groupBy: InvoiceGroupBy }) {
  const vis = BUCKET_VIS[r.bucket];
  const line = groupBy === "status" ? null : collectionLine(r);
  return (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="mono text-[12.5px] text-ink-4">{shortNo(r.number)}</span>
        <Avatar initials={r.buyer.initials} className="size-[22px] text-[9.5px]" />
      </span>
      <span className="flex items-start gap-2">
        <StatusCircle color={vis.ring} pct={vis.pct} className="mt-0.5" />
        <span className="text-[13.5px] font-medium leading-[1.35]">{r.buyer.name}</span>
      </span>
      <span className="text-[12.5px] text-ink-3">
        {r.terms} · <span className="mono">{r.shipment_ref}</span>
      </span>
      <span className="flex flex-wrap items-center gap-1.5">
        <Chip className="px-[5px]"><PriorityIcon level={vis.priority} /></Chip>
        <Chip>{money0(r.amount)}</Chip>
        {r.amount.currency !== r.reporting_amount.currency && <Chip className="text-ink-4">≈ {money0(r.reporting_amount)}</Chip>}
      </span>
      <span className={cn("text-[12px]", vis.text)}>Due {formatDate(r.due_at, { day: "2-digit", month: "short" })} · {dueLabel(r.due_at, now)}</span>
      {groupBy === "status" && r.collection_status === "promised" && r.promised_on && <span className="text-[12px] text-ok-ink">Promised for {formatDay(r.promised_on)}</span>}
      {line && <span className={cn("text-[12px]", COLLECTION_VIS[r.collection_status].text)}>{line}</span>}
    </>
  );
}

/** Columns for the board. Collection status always shows every column, so each one can take a drop. */
export function boardColumns(groups: Group<InvoiceRow>[], groupBy: InvoiceGroupBy, reportingCurrency = "USD"): BoardColumn<InvoiceRow>[] {
  if (groupBy === "status") {
    // most urgent first, whatever grouping the data came from
    const items = groups.flatMap((g) => g.items).sort((a, b) => Date.parse(a.due_at) - Date.parse(b.due_at));
    return COLLECTION.map((c) => {
      const inCol = items.filter((r) => r.collection_status === c.key);
      return {
        key: c.key,
        label: c.label,
        items: inCol,
        glyph: <StatusCircle color={COLLECTION_VIS[c.key].color} pct={COLLECTION_VIS[c.key].pct} />,
        meta: formatMoneyCompact(sumMoney(inCol.map((r) => r.reporting_amount), reportingCurrency)),
      };
    });
  }
  return groups.map((g) => {
    const vis = groupBy === "ageing" ? BUCKET_VIS[g.key as keyof typeof BUCKET_VIS] : undefined;
    return {
      key: g.key,
      label: g.label,
      items: g.items,
      glyph: <StatusCircle color={vis ? vis.ring : groupBy === "buyer" ? "var(--color-ink-4)" : "var(--color-action)"} pct={vis ? vis.pct : groupBy === "buyer" ? 100 : 50} />,
      meta: g.sum ? formatMoneyCompact(g.sum) : undefined,
    };
  });
}

interface Pending {
  inv: InvoiceRow;
  from: CollectionStatus;
  resolve: (v: unknown) => void;
  reject: (e: Error) => void;
}

export function InvoiceBoard({ groups, groupBy, now, onOpen }: { groups: Group<InvoiceRow>[]; groupBy: InvoiceGroupBy; now: number; onOpen: (r: InvoiceRow) => void }) {
  const setStatus = useSetCollectionStatus();
  const [pending, setPending] = useState<Pending | null>(null);
  const columns = boardColumns(groups, groupBy, groups.find((g) => g.sum)?.sum?.currency);

  return (
    <>
      <Board
        label="Invoices board"
        columns={columns}
        getId={(r) => r.id}
        getLabel={(r) => `${shortNo(r.number)} · ${r.buyer.name}`}
        renderCard={(r) => <Card r={r} now={now} groupBy={groupBy} />}
        onOpen={onOpen}
        emptyText="Nothing here"
        move={
          groupBy === "status"
            ? {
                check: (r, _from, to) => collectionMoveRefusal(r, to as CollectionStatus),
                onMove: (r, from, to) => {
                  const status = to as CollectionStatus;
                  // A promise needs its date before anything is saved.
                  if (status === "promised") return new Promise((resolve, reject) => setPending({ inv: r, from: from as CollectionStatus, resolve, reject }));
                  return setStatus.mutateAsync({ id: r.id, input: { status } });
                },
              }
            : undefined
        }
        lockedReason={groupBy === "status" ? undefined : LOCKED_REASON[groupBy]}
        className="animate-up"
      />
      {pending && (
        <PromiseDialog
          invoice={pending.inv}
          today={dayKey(now)}
          onCancel={() => {
            pending.reject(new Error(`${shortNo(pending.inv.number)} stays in ${COLLECTION_LABEL[pending.from]}: no promised date`));
            setPending(null);
          }}
          onSave={(promised_on) => {
            const p = pending;
            setPending(null);
            setStatus.mutateAsync({ id: p.inv.id, input: { status: "promised", promised_on } }).then(p.resolve, p.reject);
          }}
        />
      )}
    </>
  );
}

function PromiseDialog({ invoice, today, onCancel, onSave }: { invoice: InvoiceRow; today: string; onCancel: () => void; onSave: (day: string) => void }) {
  const [day, setDay] = useState(addDays(today, 7));
  const [touched, setTouched] = useState(false);
  const done = useRef(false);
  const problem = promisedDateProblem(day, today);
  const cancel = () => {
    if (done.current) return;
    done.current = true;
    onCancel();
  };
  return (
    <Dialog open onClose={cancel} title="Promised to pay">
      <form
        noValidate
        className="flex flex-col gap-3.5 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (problem || done.current) return;
          done.current = true;
          onSave(day);
        }}
      >
        <p className="m-0 text-[13px] text-ink-2">
          <span className="font-medium">{invoice.buyer.name}</span> · <span className="mono">{shortNo(invoice.number)}</span> · {formatMoney(invoice.amount)}
        </p>
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Promised payment date
          <input type="date" className={fieldClass} value={day} min={today} onChange={(e) => setDay(e.target.value)} aria-invalid={touched && !!problem} autoFocus />
        </label>
        {touched && problem && <p role="alert" className="m-0 text-[12.5px] text-block-ink">{problem}</p>}
        <p className="m-0 text-[12px] text-ink-4">This only records the promise. Nothing is sent to the buyer.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={cancel}>Keep where it was</Button>
          <Button type="submit" variant="primary">Save promised date</Button>
        </div>
      </form>
    </Dialog>
  );
}
