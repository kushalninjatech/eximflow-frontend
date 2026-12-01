"use client";

// Records other modules own (orders, shipments, invoices, receipts), listed on a party's tabs. This module only
// composes: it calls their list operations by id with the party as the filter and links to their screens by URL.
import Link from "next/link";
import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui";
import { DateText, ErrorPanel, MoneyText, StatusText } from "@/components/patterns";
import { getApiMode } from "@/lib/api/core/config";
import { useOp } from "@/lib/api/core/hooks";
import { isApiError } from "@/lib/api/core/errors";
import { hasMockOp, type OperationId, type OpInit } from "@/lib/api/core/ops";
import { IconChevronRight } from "@/components/ui/icons";
import { Section, usePartiesT } from "./shared";

type Obj = Record<string, unknown>;

const str = (o: Obj, ...keys: string[]): string | null => {
  for (const k of keys) {
    const v = o[k];
    if (typeof v === "string" && v.trim()) return v;
  }
  return null;
};

function moneyOf(o: Obj): { amount: string; currency: string } | null {
  for (const k of ["total", "amount", "outstanding", "total_amount", "value"]) {
    const v = o[k];
    if (v && typeof v === "object" && "amount" in v && "currency" in v) return v as { amount: string; currency: string };
    if (typeof v === "string" && typeof o.currency === "string") return { amount: v, currency: o.currency };
  }
  return null;
}

/** A row from any of these lists: reference, title, status, date and amount (whatever the record has). */
export interface LinkedRow {
  id: string;
  ref: string;
  title: string | null;
  status: string | null;
  at: string | null;
  money: { amount: string; currency: string } | null;
}

export function toLinkedRow(item: unknown): LinkedRow {
  const o = (item ?? {}) as Obj;
  return {
    id: String(o.id ?? ""),
    ref: str(o, "number", "ref", "reference", "doc_number", "invoice_number", "quotation_number") ?? String(o.id ?? "").slice(0, 8),
    title: str(o, "title", "subject", "product_summary", "cargo_summary", "description", "pod_name"),
    status: str(o, "status_label", "status", "phase"),
    at: str(o, "due_date", "eta", "etd", "order_date", "quotation_date", "received_on", "created_at"),
    money: moneyOf(o),
  };
}

const humanise = (s: string) => (s.charAt(0).toUpperCase() + s.slice(1)).replace(/_/g, " ");

/**
 * One section: the list call (by operationId, typed by the contract) with the party as the filter. In demo mode
 * the owning module may not have its data yet: the section then shows the count and the link only.
 */
export function LinkedRecords<K extends OperationId>({
  title,
  count,
  op,
  init,
  hrefOf,
  listHref,
  action,
  emptyText,
}: {
  title: string;
  count?: number | null;
  op: K;
  init: OpInit<K>;
  hrefOf: (row: LinkedRow) => string;
  listHref: string;
  action?: ReactNode;
  emptyText: string;
}) {
  const t = usePartiesT();
  // In the demo, an owning module that hasn't registered its data yet answers 501 `mock_missing`: skip the call
  // (no retries behind a skeleton) and show the count with a link to the list instead.
  const noMock = getApiMode() === "mock" && !hasMockOp(op);
  const q = useOp(op, init, { enabled: !noMock });
  const data = q.data as { items?: unknown[] } | undefined;
  const rows = (data?.items ?? []).slice(0, 6).map(toLinkedRow);
  const unavailable = noMock || (q.error && isApiError(q.error) && q.error.code === "mock_missing");
  return (
    <Section
      title={title}
      count={count ?? (data?.items ? data.items.length : null)}
      actions={
        <>
          {action}
          <Link href={listHref} className="inline-flex h-8 items-center rounded-control px-2 text-[12.5px] text-action hover:underline max-md:h-11">
            {t("activity.viewAll")}
          </Link>
        </>
      }
    >
      {unavailable ? (
        count === 0 ? (
          <p className="m-0 px-4 py-3.5 text-[13px] text-ink-4 md:px-5">{emptyText}</p>
        ) : (
          <Link href={listHref} className="group flex min-h-11 items-center gap-3 px-4 py-3 text-[13px] text-ink-3 hover:bg-hover hover:text-ink md:px-5">
            <span className="min-w-0 flex-1">{count ? t("activity.openList", { count }) : t("activity.seeList")}</span>
            <IconChevronRight size={14} aria-hidden className="shrink-0 text-ink-4 transition-transform duration-150 group-hover:translate-x-0.5" />
          </Link>
        )
      ) : q.isLoading ? (
        <div className="flex flex-col gap-2 p-4">
          <Skeleton className="h-9" />
          <Skeleton className="h-9" />
        </div>
      ) : q.error ? (
        <div className="p-4">
          <ErrorPanel error={q.error} onRetry={() => void q.refetch()} compact />
        </div>
      ) : rows.length === 0 ? (
        <p className="m-0 px-4 py-3.5 text-[13px] text-ink-4 md:px-5">{emptyText}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col divide-y divide-line-soft p-0">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={hrefOf(r)} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2 text-[13px] text-ink-2 hover:bg-hover hover:text-ink md:px-5">
                <span className="mono w-28 shrink-0 truncate text-[12.5px] font-medium text-ink">{r.ref}</span>
                <span className="min-w-0 flex-1 truncate text-ink-3">{r.title}</span>
                {r.status && <StatusText tone="neutral">{humanise(r.status)}</StatusText>}
                {r.money && <MoneyText value={r.money} className="text-[12.5px]" />}
                {r.at && <DateText value={r.at} className="text-[12.5px] text-ink-4" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
