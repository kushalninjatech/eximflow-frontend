"use client";

import { useState } from "react";
import type { Group } from "@/lib/api/core/types";
import { DEFAULT_PREFERENCE, useInvoices, useSaveViewPreference, useViewPreference, type AgeingBucket, type InvoiceGroupBy, type InvoiceRow, type PaymentTerms, type ViewPreference } from "@/lib/api/payments";
import { BUCKETS, GROUP_LABEL, dueLabel } from "@/lib/api/payments/ageing";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { Avatar, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { BUCKET_VIS, Chip, PriorityIcon, SegChoice, StatusCircle, Switch, fieldClass, usePopover } from "./parts";

const GROUPS: { key: InvoiceGroupBy; label: string }[] = (["ageing", "buyer", "terms"] as const).map((k) => ({ key: k, label: GROUP_LABEL[k] }));
const LAYOUTS = [{ key: "list" as const, label: "List" }, { key: "board" as const, label: "Board" }];

export interface InvoiceFilters {
  buyer?: string;
  terms?: PaymentTerms;
}

function groupColor(g: Group<InvoiceRow>, groupBy: InvoiceGroupBy): { color: string; pct: number } {
  if (groupBy === "ageing") {
    const v = BUCKET_VIS[g.key as AgeingBucket];
    return { color: v.ring, pct: v.pct };
  }
  return groupBy === "buyer" ? { color: "var(--color-ink-4)", pct: 100 } : { color: "var(--color-action)", pct: 50 };
}

const money0 = (m: InvoiceRow["amount"]) => formatMoney(m, { decimals: 0 });
const shortNo = (n: string) => n.replace(/^INV\/\d{2}-\d{2}\//, "INV ");

function AmountChips({ r }: { r: InvoiceRow }) {
  return (
    <>
      <Chip>{money0(r.amount)}</Chip>
      {r.amount.currency !== r.reporting_amount.currency && <Chip className="text-ink-4">≈ {money0(r.reporting_amount)}</Chip>}
    </>
  );
}

function FilterPopover({ buyers, filters, onFilters }: { buyers: string[]; filters: InvoiceFilters; onFilters: (f: InvoiceFilters) => void }) {
  const { open, setOpen, ref } = usePopover();
  const active = (filters.buyer ? 1 : 0) + (filters.terms ? 1 : 0);
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={active ? `Filter, ${active} active` : "Filter"}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn("relative inline-flex size-8 items-center justify-center rounded-full border border-control text-ink-3 hover:bg-canvas max-shell:size-11", open || active ? "bg-canvas" : "bg-white")}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" /></svg>
        {active > 0 && <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-action text-[10px] font-semibold text-white">{active}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Filter invoices" className="absolute right-0 top-10 z-40 flex w-[300px] max-w-[calc(100vw-32px)] animate-up flex-col gap-3.5 rounded-card border border-control bg-white p-3.5 shadow-[0_18px_44px_-14px_rgb(24_24_27/0.28)] max-md:-right-12">
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            Buyer
            <select className={fieldClass} value={filters.buyer ?? ""} onChange={(e) => onFilters({ ...filters, buyer: e.target.value || undefined })}>
              <option value="">All buyers</option>
              {buyers.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            Payment terms
            <select className={fieldClass} value={filters.terms ?? ""} onChange={(e) => onFilters({ ...filters, terms: (e.target.value || undefined) as PaymentTerms | undefined })}>
              <option value="">All terms</option>
              {(["CAD", "DA 30", "DA 45", "DA 60"] as const).map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </label>
          <button type="button" disabled={!active} onClick={() => onFilters({})} className="self-start text-[12.5px] font-medium text-action disabled:text-ink-5">
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

function DisplayPopover({ pref, onPref }: { pref: ViewPreference; onPref: (p: ViewPreference) => void }) {
  const { open, setOpen, ref } = usePopover();
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label="Display options"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn("inline-flex size-8 items-center justify-center rounded-full border border-control text-ink-3 hover:bg-canvas max-shell:size-11", open ? "bg-canvas" : "bg-white")}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M4 7h10M18 7h2M4 17h4M12 17h8" /><circle cx="16" cy="7" r="2" /><circle cx="10" cy="17" r="2" /></svg>
      </button>
      {open && (
        <div role="dialog" aria-label="Display options" className="absolute right-0 top-10 z-40 flex w-[300px] max-w-[calc(100vw-32px)] animate-up flex-col gap-3.5 rounded-card border border-control bg-white p-3.5 shadow-[0_18px_44px_-14px_rgb(24_24_27/0.28)]">
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] text-ink-4">Layout</span>
            <SegChoice label="Layout" items={LAYOUTS} value={pref.layout} onChange={(layout) => onPref({ ...pref, layout })} />
          </div>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] text-ink-4">Group by</span>
            <SegChoice label="Group by" items={GROUPS} value={pref.group_by} onChange={(group_by) => onPref({ ...pref, group_by })} />
          </div>
          <div className="flex items-center justify-between gap-2.5 text-[13px] text-ink-2">
            <span id="show-empty-label">Show empty groups</span>
            <Switch label="Show empty groups" checked={pref.show_empty} onChange={(show_empty) => onPref({ ...pref, show_empty })} />
          </div>
          <div className="border-t border-line-soft pt-2.5 text-[12px] text-ink-4">Saved as your view for this page. Admins can set the team default in Settings.</div>
        </div>
      )}
    </div>
  );
}

function ListRow({ r, now, onOpen }: { r: InvoiceRow; now: number; onOpen: (r: InvoiceRow) => void }) {
  const vis = BUCKET_VIS[r.bucket];
  const due = dueLabel(r.due_at, now);
  return (
    <button
      type="button"
      onClick={() => onOpen(r)}
      className="flex min-h-11 w-full items-center gap-3 border-b border-[#f2f2ef] bg-white py-2 pl-5 pr-3.5 text-left text-[13.5px] text-ink transition-colors hover:bg-subtle max-md:pl-3"
    >
      <PriorityIcon level={vis.priority} />
      <span className="mono w-[76px] shrink-0 whitespace-nowrap text-[12.5px] text-ink-4 max-md:hidden">{shortNo(r.number)}</span>
      <StatusCircle color={vis.ring} pct={vis.pct} />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="truncate">
          <span className="font-medium">{r.buyer.name}</span>
          <span className="text-ink-4 max-md:hidden"> · {r.terms} · due {formatDate(r.due_at, { day: "2-digit", month: "short" })}</span>
        </span>
        <span className="truncate text-[12px] text-ink-4 md:hidden">
          {shortNo(r.number)} · {money0(r.amount)} · <span className={vis.text}>{due}</span>
        </span>
      </span>
      <span className="flex shrink-0 gap-1.5 max-md:hidden"><AmountChips r={r} /></span>
      <Avatar initials={r.buyer.initials} className="size-[22px] text-[9.5px]" />
      <span className={cn("mono w-[92px] shrink-0 whitespace-nowrap text-right text-[12px] max-md:hidden", vis.text)}>{due}</span>
    </button>
  );
}

function ListView({ groups, groupBy, now, onOpen }: { groups: Group<InvoiceRow>[]; groupBy: InvoiceGroupBy; now: number; onOpen: (r: InvoiceRow) => void }) {
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  return (
    <section aria-label="Invoices list" className="flex animate-up flex-col gap-1" style={{ animationDelay: "0.06s" }}>
      {groups.map((g) => {
        const k = `${groupBy}:${g.key}`;
        const open = !folded[k];
        const { color, pct } = groupColor(g, groupBy);
        return (
          <div key={k} className="flex flex-col">
            <h3 className="m-0">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setFolded((f) => ({ ...f, [k]: !f[k] }))}
                className="flex h-[38px] w-full items-center gap-[9px] rounded-control bg-[#f6f6f3] px-3.5 text-left text-[13px] font-normal text-ink hover:bg-line-soft max-shell:h-11"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cn("text-ink-5 transition-transform", open && "rotate-90")}><path d="M8 5l10 7-10 7z" /></svg>
                <StatusCircle color={color} pct={pct} />
                <span className="truncate font-medium">{g.label}</span>
                <span className="mono text-[12.5px] text-ink-4">{g.count}</span>
                {g.sum && <span className="mono ml-auto text-[12px] text-ink-4" title={`${g.sum.currency} equivalent`}>{formatMoneyCompact(g.sum)}</span>}
              </button>
            </h3>
            {open && (g.items.length ? g.items.map((r) => <ListRow key={r.id} r={r} now={now} onOpen={onOpen} />) : <div className="pb-3 pl-11 pr-5 pt-2.5 text-[12.5px] text-ink-5">Nothing here</div>)}
          </div>
        );
      })}
    </section>
  );
}

function BoardView({ groups, groupBy, now, onOpen }: { groups: Group<InvoiceRow>[]; groupBy: InvoiceGroupBy; now: number; onOpen: (r: InvoiceRow) => void }) {
  return (
    <section aria-label="Invoices board" className="animate-up overflow-x-auto pb-2.5" style={{ animationDelay: "0.06s" }}>
      <div className="flex w-max min-w-full items-start gap-3">
        {groups.map((g) => {
          const { color, pct } = groupColor(g, groupBy);
          return (
            <div key={g.key} className="flex w-[84vw] shrink-0 flex-col gap-2 rounded-card bg-[#f6f6f3] px-2 pb-2.5 pt-2 shell:w-[304px]">
              <h3 className="m-0 flex h-[30px] items-center gap-2 px-1.5 text-[13px] font-medium">
                <StatusCircle color={color} pct={pct} />
                <span className="truncate">{g.label}</span>
                <span className="mono text-[12.5px] font-normal text-ink-4">{g.count}</span>
                {g.sum && <span className="mono ml-auto text-[12px] font-normal text-ink-4">{formatMoneyCompact(g.sum)}</span>}
              </h3>
              {g.items.map((r) => {
                const vis = BUCKET_VIS[r.bucket];
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => onOpen(r)}
                    className="flex flex-col gap-[9px] rounded-[10px] border border-[#e9e9e5] bg-white px-[13px] py-3 text-left text-ink shadow-[0_1px_2px_rgb(24_24_27/0.04)] transition hover:-translate-y-px hover:border-ink-6 hover:shadow-lift"
                  >
                    <span className="flex items-center justify-between gap-2">
                      <span className="mono text-[12.5px] text-ink-4">{shortNo(r.number)}</span>
                      <Avatar initials={r.buyer.initials} className="size-[22px] text-[9.5px]" />
                    </span>
                    <span className="flex items-start gap-2">
                      <StatusCircle color={vis.ring} pct={vis.pct} className="mt-0.5" />
                      <span className="text-[13.5px] font-medium leading-[1.35]">{r.buyer.name}</span>
                    </span>
                    <span className="text-[12.5px] text-ink-3">{r.terms} · due {formatDate(r.due_at, { day: "2-digit", month: "short" })}</span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      <Chip className="px-[5px]"><PriorityIcon level={vis.priority} /></Chip>
                      <AmountChips r={r} />
                    </span>
                    <span className={cn("text-[12px]", vis.text)}>Due {formatDate(r.due_at, { day: "2-digit", month: "short" })} · {dueLabel(r.due_at, now)}</span>
                  </button>
                );
              })}
              {g.items.length === 0 && <div className="rounded-[10px] border border-dashed border-control py-4 text-center text-[12px] text-ink-5">Nothing here</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function InvoicesPanel({ bucket, buyers, onOpen }: { bucket: AgeingBucket | "all"; buyers: string[]; onOpen: (r: InvoiceRow) => void }) {
  const prefQuery = useViewPreference();
  const savePref = useSaveViewPreference();
  const pref = prefQuery.data ?? DEFAULT_PREFERENCE;
  const [filters, setFilters] = useState<InvoiceFilters>({});
  const invoices = useInvoices({ bucket, group_by: pref.group_by, include_empty: pref.show_empty, ...filters });
  const now = useNow(60_000);
  const onPref = (p: ViewPreference) => savePref.mutate(p);
  const bucketLabel = bucket === "all" ? "all open" : BUCKETS.find((b) => b.key === bucket)!.label.toLowerCase();
  const total = invoices.data?.total;

  return (
    <section aria-labelledby="open-invoices" className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="open-invoices" className="m-0 text-[14px] font-semibold">Open invoices</h2>
        <span className="text-[12.5px] text-ink-4">{bucketLabel}</span>
      </div>
      <div className="flex animate-up flex-wrap items-center justify-between gap-2">
        <div role="tablist" aria-label="Layout" className="flex flex-wrap items-center gap-1.5">
          {LAYOUTS.map((l) => {
            const on = pref.layout === l.key;
            return (
              <button
                key={l.key}
                role="tab"
                type="button"
                aria-selected={on}
                onClick={() => onPref({ ...pref, layout: l.key })}
                className={cn("inline-flex h-[30px] items-center rounded-full border border-control px-3 text-[13px] transition-colors max-shell:h-11 max-shell:px-4", on ? "bg-[#f1f1ee] font-semibold text-ink" : "bg-white text-ink-3 hover:bg-[#f7f7f5]")}
              >
                {l.label}
              </button>
            );
          })}
        </div>
        <div className="flex items-center gap-1.5">
          {total !== undefined && (
            <span className="mr-1 text-[12.5px] text-ink-4 max-md:hidden">
              {total} {total === 1 ? "item" : "items"} · grouped by {GROUP_LABEL[pref.group_by].toLowerCase()}
            </span>
          )}
          <FilterPopover buyers={buyers} filters={filters} onFilters={setFilters} />
          <DisplayPopover pref={pref} onPref={onPref} />
        </div>
      </div>

      {invoices.isError ? (
        <ErrorState error={invoices.error} onRetry={() => invoices.refetch()} />
      ) : !invoices.data ? (
        <div className="flex flex-col gap-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : invoices.data.total === 0 && !pref.show_empty ? (
        <EmptyState title="No open invoices here">
          {filters.buyer || filters.terms ? "Nothing matches these filters. Clear them to see every open invoice." : "Invoices in this bucket will show up here."}
        </EmptyState>
      ) : pref.layout === "list" ? (
        <ListView groups={invoices.data.groups} groupBy={pref.group_by} now={now} onOpen={onOpen} />
      ) : (
        <BoardView groups={invoices.data.groups} groupBy={pref.group_by} now={now} onOpen={onOpen} />
      )}
    </section>
  );
}
