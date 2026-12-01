"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import {
  GROUP_DEFS,
  useOrders,
  useOrdersViewPreferences,
  useSaveOrdersViewPreferences,
  type OrderChannel,
  type OrderGroup,
  type OrderRow,
  type OrdersGroupBy,
  type OrdersLayout,
  type OrdersView,
  type OrdersViewPreferences,
} from "@/lib/api/orders";
import { useNow } from "@/lib/use-now";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { GroupedBoard, GroupedList, type ViewGroup } from "./views/grouped";
import { C, type Glyph } from "./views/parts";
import { Seg, ViewToolbar } from "./views/toolbar";
import { formatAgo, formatMoneyExact, formatQuantity, formatSums, toneColor } from "./format";
import { OrderKpis } from "./order-kpis";
import { OrderPanel } from "./order-panel";
import { formatMoneyCompact } from "@/lib/format";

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

const STAGE_LABEL: Record<OrderRow["stage"], string> = {
  requirement: "Requirement",
  quotation_sent: "Quotation sent",
  po_received: "PO received",
  pi_issued: "PI issued",
};

const CHANNEL_LABEL: Record<OrderChannel, string> = { email: "Email", whatsapp: "WhatsApp" };

const LAYOUTS: { key: OrdersLayout; label: string }[] = [
  { key: "list", label: "List" },
  { key: "board", label: "Board" },
];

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

function toViewGroups(groups: OrderGroup[], selected: string | null, now: number): ViewGroup[] {
  return groups.map((g) => {
    const sum = formatSums(g.sums, g.sum_estimated);
    return {
      key: g.key,
      label: g.label,
      count: g.count,
      sum,
      sumLabel: sum ? `${g.sum_estimated ? "About " : ""}${g.sums.map(formatMoneyExact).join(" + ")} in ${g.label}` : undefined,
      glyph: GROUP_GLYPH[g.key] ?? { color: C.ink4, pct: 100 },
      items: g.items.map((r) => {
        const ago = formatAgo(r.updated_at, now);
        return {
          id: r.id,
          code: r.ref,
          title: r.customer,
          sub: `${r.product} · ${formatQuantity(r.quantity)}`,
          glyph: STAGE_GLYPH[r.stage],
          glyphLabel: STAGE_LABEL[r.stage],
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
      }),
    };
  });
}

export function OrdersScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const selected = params.get("id");
  const now = useNow(60_000);

  const prefsQ = useOrdersViewPreferences();
  const savePrefs = useSaveOrdersViewPreferences();
  const prefs = prefsQ.data ?? DEFAULT_PREFS;
  const setPrefs = (patch: Partial<OrdersViewPreferences>) => savePrefs.mutate({ ...prefs, ...patch });

  const [view, setView] = useState<OrdersView>("all");
  const [channel, setChannel] = useState<ChannelFilter>("all");
  const [q, setQ] = useState("");
  const [folded, setFolded] = useState<Record<string, boolean>>({});

  const query = { view, group_by: prefs.group_by, channel: channel === "all" ? undefined : channel, q: q.trim() || undefined, show_empty: prefs.show_empty };
  const orders = useOrders(query, !prefsQ.isLoading);
  const data = orders.data;

  const groups = useMemo(() => (data ? toViewGroups(data.groups, selected, now) : []), [data, selected, now]);
  const flat = useMemo(() => groups.flatMap((g) => g.items.map((i) => i.id)), [groups]);
  const at = selected ? flat.indexOf(selected) : -1;

  const select = useCallback(
    (id: string | null) => {
      router.replace(id ? `${pathname}?id=${encodeURIComponent(id)}` : pathname, { scroll: false });
    },
    [router, pathname],
  );
  const close = useCallback(() => select(null), [select]);

  const filterCount = (view !== "all" ? 1 : 0) + (channel !== "all" ? 1 : 0) + (q.trim() ? 1 : 0);
  const total = data?.total ?? 0;
  const groupLabel = GROUP_DEFS[prefs.group_by].label.toLowerCase();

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
          layouts={LAYOUTS}
          layout={prefs.layout}
          onLayout={(layout) => setPrefs({ layout })}
          groupOptions={GROUP_OPTIONS}
          groupBy={prefs.group_by}
          onGroupBy={(group_by) => setPrefs({ group_by })}
          showEmpty={prefs.show_empty}
          onShowEmpty={(show_empty) => setPrefs({ show_empty })}
          countText={`${total} ${total === 1 ? "item" : "items"} · grouped by ${groupLabel}`}
          filterCount={filterCount}
          filter={
            <>
              <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
                Search
                <input
                  type="search"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Reference, customer or product"
                  className="h-8 rounded-control border border-control px-2.5 text-[13px] text-ink outline-none focus:border-action max-shell:h-11"
                />
              </label>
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
                    setQ("");
                  }}
                  className="self-start text-[12.5px] font-medium text-action hover:text-action-hover"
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
        ) : total === 0 && !prefs.show_empty ? (
          <EmptyState title={filterCount ? "No orders match these filters" : "No orders yet"}>
            {filterCount ? "Clear a filter to see more." : "Requirements from email and WhatsApp show up here once AI has read them."}
          </EmptyState>
        ) : prefs.layout === "list" ? (
          <GroupedList groups={groups} folded={folded} onToggle={(k) => setFolded((f) => ({ ...f, [k]: !f[k] }))} onPick={select} label="Orders list" />
        ) : (
          <GroupedBoard groups={groups} onPick={select} label="Orders board" />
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
