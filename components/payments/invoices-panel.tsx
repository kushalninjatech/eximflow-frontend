"use client";

import { useMemo, useState } from "react";
import type { Group } from "@/lib/api/core/types";
import {
  DEFAULT_PREFERENCE,
  useInvoices,
  useRealisation,
  useReminders,
  useSaveViewPreference,
  useViewPreference,
  type AgeingBucket,
  type InvoiceGroupBy,
  type InvoiceRow,
  type InvoicesView,
  type PaymentTerms,
  type ViewPreference,
} from "@/lib/api/payments/legacy";
import { BUCKETS, GROUP_LABEL, dueLabel } from "@/lib/api/payments/legacy/ageing";
import { formatDate, formatMoney, formatMoneyCompact } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { SearchField } from "@/components/search/find";
import { Select } from "@/components/ui/combobox";
import { Avatar, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { Calendar, Timeline, ViewTabs } from "@/components/views";
import { COLLECTION_VIS, InvoiceBoard, collectionLine } from "./invoice-board";
import { invoiceCalendarEvents, invoiceTimelineRows, searchGroups, shortNo } from "./invoice-views";
import { BUCKET_VIS, Chip, PriorityIcon, SegChoice, StatusCircle, Switch, usePopover } from "./parts";

const SHORT_GROUP: Record<InvoiceGroupBy, string> = { status: "Status", ageing: "Ageing", buyer: "Buyer", terms: "Terms" };
const GROUPS: { key: InvoiceGroupBy; label: string }[] = (["status", "ageing", "buyer", "terms"] as const).map((k) => ({ key: k, label: SHORT_GROUP[k] }));
const VIEWS: InvoicesView[] = ["list", "board", "timeline", "calendar"];

export interface InvoiceFilters {
  buyer?: string;
  terms?: PaymentTerms;
}

function groupColor(g: Group<InvoiceRow>, groupBy: InvoiceGroupBy): { color: string; pct: number } {
  if (groupBy === "status") return COLLECTION_VIS[g.key as InvoiceRow["collection_status"]];
  if (groupBy === "ageing") {
    const v = BUCKET_VIS[g.key as AgeingBucket];
    return { color: v.ring, pct: v.pct };
  }
  return groupBy === "buyer" ? { color: "var(--color-ink-4)", pct: 100 } : { color: "var(--color-action)", pct: 50 };
}

const money0 = (m: InvoiceRow["amount"]) => formatMoney(m, { decimals: 0 });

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
          <div className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            <label htmlFor="inv-filter-buyer">Buyer</label>
            <Select
              id="inv-filter-buyer"
              value={filters.buyer ?? ""}
              onChange={(v) => onFilters({ ...filters, buyer: v || undefined })}
              options={[{ value: "", label: "All buyers" }, ...buyers.map((b) => ({ value: b, label: b }))]}
            />
          </div>
          <div className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            <label htmlFor="inv-filter-terms">Payment terms</label>
            <Select
              id="inv-filter-terms"
              value={filters.terms ?? ""}
              onChange={(v) => onFilters({ ...filters, terms: (v || undefined) as PaymentTerms | undefined })}
              options={[{ value: "", label: "All terms" }, ...(["CAD", "DA 30", "DA 45", "DA 60"] as const).map((t) => ({ value: t, label: t }))]}
            />
          </div>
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
  const line = collectionLine(r);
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
          {line && <span className={cn("max-md:hidden", COLLECTION_VIS[r.collection_status].text)}> · {line}</span>}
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

export function InvoicesPanel({ bucket, buyers, onOpen }: { bucket: AgeingBucket | "all"; buyers: string[]; onOpen: (r: InvoiceRow) => void }) {
  const prefQuery = useViewPreference();
  const savePref = useSaveViewPreference();
  const pref = prefQuery.data ?? DEFAULT_PREFERENCE;
  const [filters, setFilters] = useState<InvoiceFilters>({});
  const [query, setQuery] = useState("");
  const invoices = useInvoices({ bucket, group_by: pref.group_by, include_empty: pref.show_empty, ...filters });
  const reminders = useReminders();
  const realisation = useRealisation();
  const now = useNow(60_000);
  const onPref = (p: ViewPreference) => savePref.mutate(p);
  const bucketLabel = bucket === "all" ? "all open" : BUCKETS.find((b) => b.key === bucket)!.label.toLowerCase();
  const groups = useMemo(() => (invoices.data ? searchGroups(invoices.data.groups, query, pref.show_empty) : []), [invoices.data, query, pref.show_empty]);
  const items = useMemo(() => groups.flatMap((g) => g.items), [groups]);
  const total = invoices.data ? items.length : undefined;
  const view = pref.layout;
  const pack = realisation.data?.pack;
  const filtered = !!(filters.buyer || filters.terms || query.trim());

  const scrollToRealisation = () => document.getElementById("realisation-h")?.scrollIntoView({ behavior: "smooth", block: "start" });

  return (
    <section aria-labelledby="open-invoices" className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 id="open-invoices" className="m-0 text-[14px] font-semibold">Open invoices</h2>
        <span className="text-[12.5px] text-ink-4">{bucketLabel}</span>
      </div>
      <div className="flex animate-up flex-wrap items-center justify-between gap-2">
        <ViewTabs label="Invoices view" views={VIEWS} value={view} onChange={(v) => onPref({ ...pref, layout: v as InvoicesView })} />
        <div className="flex w-full items-center gap-1.5 sm:w-auto">
          {total !== undefined && (view === "list" || view === "board") && (
            <span className="mr-1 whitespace-nowrap text-[12.5px] text-ink-4 max-lg:hidden">
              {total} {total === 1 ? "item" : "items"} · grouped by {GROUP_LABEL[pref.group_by].toLowerCase()}
            </span>
          )}
          <SearchField value={query} onChange={setQuery} label="Search invoices" placeholder="Search invoice, buyer, shipment" className="min-w-0 flex-1 sm:w-[260px] sm:flex-none" />
          <FilterPopover buyers={buyers} filters={filters} onFilters={setFilters} />
          {(view === "list" || view === "board") && <DisplayPopover pref={pref} onPref={onPref} />}
        </div>
      </div>

      {invoices.isError ? (
        <ErrorState error={invoices.error} onRetry={() => invoices.refetch()} />
      ) : !invoices.data ? (
        <div className="flex flex-col gap-2">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : items.length === 0 && !(pref.show_empty && (view === "list" || view === "board")) && !(view === "board" && pref.group_by === "status") ? (
        <EmptyState title={query.trim() ? `No invoices match “${query.trim()}”` : "No open invoices here"}>
          {filtered ? "Nothing matches this search or these filters. Clear them to see every open invoice." : "Invoices in this bucket will show up here."}
        </EmptyState>
      ) : view === "list" ? (
        <ListView groups={groups} groupBy={pref.group_by} now={now} onOpen={onOpen} />
      ) : view === "board" ? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-4">
            <span>Group by</span>
            <div className="w-full max-w-[340px] sm:w-[340px]">
              <SegChoice label="Group board by" items={GROUPS} value={pref.group_by} onChange={(group_by) => onPref({ ...pref, group_by })} />
            </div>
            {pref.group_by === "status" && <span className="max-md:hidden">Drag a card to record where collecting stands. Nothing is sent to the buyer.</span>}
          </div>
          <InvoiceBoard groups={groups} groupBy={pref.group_by} now={now} onOpen={onOpen} />
        </>
      ) : view === "timeline" ? (
        <Timeline
          label="Invoices timeline"
          rowLabel="Invoice"
          now={now}
          rows={invoiceTimelineRows(items, { now, reminders: reminders.data ?? [], pack, onOpen })}
          legend={[
            { tone: "soft", label: "Invoice date → due" },
            { tone: "block", label: "Overdue" },
            { tone: "ok", label: "Promised to pay" },
            { tone: "info", label: "Reminder sent", mark: true },
            { tone: "warn", label: "Reminder waiting in Approvals", mark: true },
            { tone: "block", label: pack ? `Realise by (${pack.certificate})` : "Realise by", mark: true },
          ]}
        />
      ) : (
        <Calendar
          label="Invoices calendar"
          now={now}
          caption={pack ? `Due dates, promised payments, realisation deadlines and ${pack.certificate} filing deadlines` : undefined}
          events={invoiceCalendarEvents(items, { now, realisation: bucket === "all" && !filters.terms ? (realisation.data?.items ?? []).filter((x) => !filters.buyer || x.buyer === filters.buyer) : [], pack, query, onOpen, onOpenRealisation: scrollToRealisation })}
        />
      )}
    </section>
  );
}
