"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  GROUP_DEFS,
  STAGE_NAME,
  stageMoveRefusal,
  useMoveOrderStage,
  useOrders,
  useOrdersViewPreferences,
  useSaveOrdersViewPreferences,
  type OrderChannel,
  type OrderGroup,
  type OrderRow,
  type OrderStage,
  type OrdersGroupBy,
  type OrdersLayout,
  type OrdersView,
  type OrdersViewPreferences,
} from "@/lib/api/orders";
import { useNow } from "@/lib/use-now";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { SearchField } from "@/components/search/find";
import { Board, Calendar, Timeline, ViewTabs, type BoardColumn, type BoardMove, type ViewKey } from "@/components/views";
import { formatMoneyCompact } from "@/lib/format";
import { CardBody, GroupedList, type ViewGroup, type ViewItem } from "./views/grouped";
import { C, StateIcon, type Glyph } from "./views/parts";
import { Seg, ViewToolbar } from "./views/toolbar";
import { formatAgo, formatMoneyExact, formatQuantity, formatSums, toneColor } from "./format";
import { OrderKpis } from "./order-kpis";
import { OrderPanel } from "./order-panel";
import { ORDER_TIMELINE_LEGEND, orderCalendarEvents, orderTimelineRows } from "./schedule";

const DEFAULT_PREFS: OrdersViewPreferences = { layout: "board", group_by: "stage", show_empty: false };

const STAGE_GLYPH: Record<OrderRow["stage"], Glyph> = {
  requirement: { color: C.ink5, pct: 0, dashed: true },
  quotation_sent: { color: C.warn, pct: 50 },
  po_received: { color: C.ok, pct: 75 },
  pi_issued: { color: C.action, pct: 100 },
};

const GROUP_GLYPH: Record<string, Glyph> = {
  ...STAGE_GLYPH,
  needs_you: { color: C.warn, pct: 50 },
  waiting_on_buyer: { color: C.ink4, pct: 25 },
  on_track: { color: C.ok, pct: 100 },
  email: { color: C.action, pct: 100 },
  whatsapp: { color: C.ok, pct: 100 },
};

const CHANNEL_LABEL: Record<OrderChannel, string> = { email: "Email", whatsapp: "WhatsApp" };

const VIEWS: OrdersLayout[] = ["list", "board", "timeline", "calendar"];

/** Groupings that are worked out, not set by hand: the board says how to move cards instead. */
const LOCKED: Partial<Record<OrdersGroupBy, string>> = {
  next_step: "Next step follows each order's open actions. Open an order and act on it to move it; group by stage to drag between stages.",
  channel: "Channel is where the buyer wrote to you, so it can't be dragged. Open an order to reply on another channel.",
};

const GROUP_OPTIONS = (Object.keys(GROUP_DEFS) as OrdersGroupBy[]).map((k) => ({ key: k, label: GROUP_DEFS[k].label }));

const VIEW_OPTIONS: { key: OrdersView; label: string }[] = [
  { key: "all", label: "All" },
  { key: "needs_you", label: "Needs you" },
  { key: "waiting_on_buyer", label: "Waiting" },
  { key: "on_track", label: "On track" },
];

type ChannelFilter = OrderChannel | "all";
const CHANNEL_OPTIONS: { key: ChannelFilter; label: string }[] = [
  { key: "all", label: "Any channel" },
  { key: "email", label: "Email" },
  { key: "whatsapp", label: "WhatsApp" },
];

function compactValue(r: OrderRow): string {
  return (r.value_estimated ? "~" : "") + formatMoneyCompact(r.value);
}

function toViewItem(r: OrderRow, selected: string | null, now: number): ViewItem {
  const ago = formatAgo(r.updated_at, now);
  return {
    id: r.id,
    code: r.ref,
    title: r.customer,
    sub: `${r.product} · ${formatQuantity(r.quantity)}`,
    glyph: STAGE_GLYPH[r.stage],
    glyphLabel: STAGE_NAME[r.stage],
    chips: [
      { text: compactValue(r) },
      { text: r.status.label, dot: toneColor[r.status.tone] },
      ...(r.ai_note ? [{ text: r.ai_note, dot: C.aiCyan }] : []),
    ],
    priority: r.priority,
    avatarName: r.customer,
    date: ago,
    foot: `${CHANNEL_LABEL[r.channel]} · ${ago}`,
    selected: r.id === selected,
  };
}

const sumOf = (g: OrderGroup) => {
  const sum = formatSums(g.sums, g.sum_estimated);
  return { sum, sumLabel: sum ? `${g.sum_estimated ? "About " : ""}${g.sums.map(formatMoneyExact).join(" + ")} in ${g.label}` : undefined };
};

function toViewGroups(groups: OrderGroup[], selected: string | null, now: number): ViewGroup[] {
  return groups.map((g) => ({
    key: g.key,
    label: g.label,
    count: g.count,
    ...sumOf(g),
    glyph: GROUP_GLYPH[g.key] ?? { color: C.ink4, pct: 100 },
    items: g.items.map((r) => toViewItem(r, selected, now)),
  }));
}

function toColumns(groups: OrderGroup[]): BoardColumn<OrderRow>[] {
  return groups.map((g) => {
    const { sum, sumLabel } = sumOf(g);
    return {
      key: g.key,
      label: g.label,
      items: g.items,
      glyph: <StateIcon glyph={GROUP_GLYPH[g.key] ?? { color: C.ink4, pct: 100 }} />,
      meta: sum ? <span aria-label={sumLabel}>{sum}</span> : undefined,
    };
  });
}

export function OrdersScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("id");
  const now = useNow(60_000);

  const toast = useToast();
  const prefsQ = useOrdersViewPreferences();
  const savePrefs = useSaveOrdersViewPreferences();
  const prefs = prefsQ.data ?? DEFAULT_PREFS;
  const setPrefs = (patch: Partial<OrdersViewPreferences>) => savePrefs.mutate({ ...prefs, ...patch });
  const layout: OrdersLayout = VIEWS.includes(prefs.layout) ? prefs.layout : "board";
  const grouped = layout === "list" || layout === "board";
  const moveStage = useMoveOrderStage();

  const [view, setView] = useState<OrdersView>("all");
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [q, setQ] = useState("");
  const [folded, setFolded] = useState<Record<string, boolean>>({});

  // A stage board always shows every stage, so there is somewhere to drop.
  const stageBoard = layout === "board" && prefs.group_by === "stage";
  const query = { view, group_by: prefs.group_by, channel: channel === "all" ? undefined : channel, q: q.trim() || undefined, show_empty: prefs.show_empty || stageBoard };
  const orders = useOrders(query, !prefsQ.isLoading);
  const data = orders.data;

  const groups = useMemo(() => (data ? toViewGroups(data.groups, selected, now) : []), [data, selected, now]);
  const rows = useMemo(() => (data ? data.groups.flatMap((g) => g.items) : []), [data]);
  const flat = useMemo(() => rows.map((r) => r.id), [rows]);
  const at = selected ? flat.indexOf(selected) : -1;

  const select = useCallback(
    (id: string | null) => {
      router.replace(id ? `${pathname}?id=${encodeURIComponent(id)}` : pathname, { scroll: false });
    },
    [router, pathname],
  );
  const close = useCallback(() => select(null), [select]);

  const columns = useMemo(() => (data ? toColumns(data.groups) : []), [data]);
  const timelineRows = useMemo(() => orderTimelineRows(rows, now, select), [rows, now, select]);
  const events = useMemo(() => orderCalendarEvents(rows, now, select), [rows, now, select]);

  const move: BoardMove<OrderRow> | undefined =
    prefs.group_by === "stage"
      ? {
          check: (r, _from, to) => stageMoveRefusal(r, to as OrderStage),
          onMove: async (r, _from, to) => {
            const res = await moveStage.mutateAsync({ id: r.id, stage: to as OrderStage });
            toast(res.draft?.text ?? `${r.ref} moved to ${STAGE_NAME[to as OrderStage]}`, res.draft ? { action: { label: "Review", onClick: () => router.push("/approvals") } } : undefined);
          },
        }
      : undefined;

  const filterCount = (view !== "all" ? 1 : 0) + (channel !== "all" ? 1 : 0);
  const total = data?.total ?? 0;
  const groupLabel = GROUP_DEFS[prefs.group_by].label.toLowerCase();
  const countText = `${total} ${total === 1 ? "order" : "orders"}${grouped ? ` · grouped by ${groupLabel}` : ""}`;

  return (
    <>
      <PageHeader
        title="Orders"
        meta="Requirements → quotations → POs and proforma invoices"
        actions={
          <>
            <ButtonLink href={`/purser?q=${encodeURIComponent("Show my current price lists")}`} variant="secondary" className="max-md:hidden">
              Price lists
            </ButtonLink>
            <ButtonLink href={`/purser?q=${encodeURIComponent("Draft a new quotation")}`} variant="primary" className="max-shell:h-11">
              New quotation
            </ButtonLink>
          </>
        }
      />
      <PageBody className="gap-5 max-md:pt-[18px]">
        <OrderKpis kpis={data?.kpis} now={now} />

        <ViewToolbar
          tabs={<ViewTabs views={VIEWS as ViewKey[]} value={layout} onChange={(v) => setPrefs({ layout: v as OrdersLayout })} label="Orders view" />}
          search={<SearchField value={q} onChange={setQ} placeholder="Reference, customer or product" label="Search orders" className="w-[260px] max-md:min-w-0 max-md:flex-1" />}
          countText={countText}
          filterCount={filterCount}
          display={grouped ? { groupOptions: GROUP_OPTIONS, groupBy: prefs.group_by, onGroupBy: (group_by) => setPrefs({ group_by }), showEmpty: prefs.show_empty, onShowEmpty: (show_empty) => setPrefs({ show_empty }) } : undefined}
          filter={
            <>
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] text-ink-4">Next step</span>
                <Seg options={VIEW_OPTIONS} value={view} onChange={setView} label="Next step" />
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-[12px] text-ink-4">Channel</span>
                <Seg options={CHANNEL_OPTIONS} value={channel} onChange={setChannel} label="Channel" />
              </div>
              {filterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setView("all");
                    setChannel("all");
                  }}
                  className="self-start text-[12.5px] font-medium text-action hover:text-action-hover max-shell:min-h-11"
                >
                  Clear filters
                </button>
              )}
            </>
          }
        />

        {orders.isError ? (
          <ErrorState error={orders.error} onRetry={() => orders.refetch()} />
        ) : !data ? (
          <div className="flex flex-col gap-2" aria-label="Loading orders">
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-11" />)}
          </div>
        ) : total === 0 && !(grouped && query.show_empty) ? (
          <EmptyState title={q.trim() ? `No orders match “${q.trim()}”` : filterCount ? "No orders match these filters" : "No orders yet"}>
            {q.trim() || filterCount ? "Clear the search or a filter to see more." : "Requirements from email and WhatsApp show up here once AI has read them."}
          </EmptyState>
        ) : layout === "list" ? (
          <GroupedList groups={groups} folded={folded} onToggle={(k) => setFolded((f) => ({ ...f, [k]: !f[k] }))} onPick={select} label="Orders list" />
        ) : layout === "board" ? (
          <Board
            label="Orders board"
            className="animate-up"
            columns={columns}
            getId={(r) => r.id}
            getLabel={(r) => `${r.ref} · ${r.customer}`}
            renderCard={(r) => <CardBody item={toViewItem(r, selected, now)} />}
            onOpen={(r) => select(r.id)}
            move={move}
            lockedReason={LOCKED[prefs.group_by]}
          />
        ) : layout === "timeline" ? (
          <Timeline label="Orders timeline" rows={timelineRows} now={now} legend={ORDER_TIMELINE_LEGEND} rowLabel="Order" />
        ) : (
          <Calendar label="Orders calendar" events={events} now={now} caption="Follow-ups, quotation expiry, PI and advance due, requested deliveries" />
        )}
      </PageBody>

      {selected && (
        <OrderPanel
          id={selected}
          now={now}
          onClose={close}
          onPrev={flat.length > 1 && at >= 0 ? () => select(flat[(at - 1 + flat.length) % flat.length]) : undefined}
          onNext={flat.length > 1 && at >= 0 ? () => select(flat[(at + 1) % flat.length]) : undefined}
        />
      )}
    </>
  );
}
