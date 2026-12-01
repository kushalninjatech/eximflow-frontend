"use client";

// SHP-01 Shipments — every active shipment at a glance, and what needs action today. Layouts: List · Board ·
// Timeline · Calendar · Map. Quick views: Needs attention, At sea, Imports, Mine. Filters per phase and per status
// track, risk, buyer, cargo and direction (all in the URL; the layout and grouping are remembered per person).
// Group by phase, any one track, risk or buyer; the board lets you drag only when grouped by a track.
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Flag, MoneyText } from "@/components/ui";
import { AiMark } from "@/components/ai";
import { BulkEditDialog, DataTable, ListPage, matchAll, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { useShortcut } from "@/components/shell/shortcuts";
import { useShell } from "@/components/shell/shell-context";
import { formatDate, formatRelative } from "@/lib/format";
import { usePermission } from "@/lib/permissions";
import { useAiFeature, useMe } from "@/lib/api/me";
import { useShipmentList, useShipmentPeople, useUpdateAnyShipment, type ShipmentRow } from "@/lib/api/shipments";
import { PHASES, RISK_ORDER, TRACK_PATHS, toCard } from "@/lib/api/shipments/logic";
import { useShipLabels, useShipT } from "../i18n";
import { TrackLanes } from "../parts/track-lanes";
import { RiskChip } from "../parts/risk-chip";
import { NewShipmentDialog } from "../new-shipment-dialog";
import { GROUP_IDS, useShipmentGroups } from "./groups";
import { BoardView, CalendarView, MapView, ShipmentCard, TimelineView } from "./views";

const CATEGORIES = ["chemicals", "pharma", "textiles", "agri", "food", "engineering", "ceramics", "electronics", "other"] as const;
const VIEWS = ["list", "board", "timeline", "calendar", "map"] as const;

export function ShipmentsScreen() {
  const t = useShipT();
  const L = useShipLabels();
  const router = useRouter();
  const params = useSearchParams();
  const shell = useShell();
  const canWrite = usePermission("trade:write");
  const canSeeValue = usePermission("finance:read");
  const purser = useAiFeature("purser");
  const me = useMe();
  const people = useShipmentPeople();
  const [creating, setCreating] = useState(false);
  const newOpen = creating || params.get("new") === "1";
  const closeNew = () => {
    setCreating(false);
    if (params.get("new")) {
      const next = new URLSearchParams(params.toString());
      next.delete("new");
      router.replace(`/shipments${next.toString() ? `?${next}` : ""}`, { scroll: false });
    }
  };

  // Buyers seen so far feed the customer filter (the API filters by one customer id).
  const [customers, setCustomers] = useState<{ value: string; label: string; hint?: string }[]>([]);

  const fields = useMemo<FilterField<ShipmentRow>[]>(
    () => [
      { id: "phase", label: t("list.filter.phase"), type: "enum", options: PHASES.map((p) => ({ value: p, label: L.phase(p) })), value: (r) => r.phase },
      ...(["ops", "documents", "money", "regulatory"] as const).map((track) => ({
        id: track,
        label: L.track(track),
        type: "enum" as const,
        group: t("list.filter.tracks"),
        options: [...TRACK_PATHS[track], ...(track === "regulatory" ? ["not_applicable"] : [])].map((s) => ({ value: s, label: L.state(track, s) })),
        value: (r: ShipmentRow) => r.tracks[track].state,
      })),
      { id: "risk", label: t("list.filter.risk"), type: "enum", options: RISK_ORDER.map((r) => ({ value: r, label: L.risk(r), tone: r === "blocking" ? "block" : r === "watch" ? "warn" : "ok" })), value: (r) => r.risk_level },
      { id: "customer", label: t("list.filter.customer"), type: "enum", options: customers, value: (r) => r.customer_id, operators: ["in"], toQuery: (c) => ({ customer: c.values[0] }) },
      { id: "cargo", label: t("list.filter.cargo"), type: "enum", options: CATEGORIES.map((c) => ({ value: c, label: t(`list.cargo.${c}`) })), operators: ["in"], toQuery: (c) => ({ cargo: c.values[0] }) },
      { id: "trade_direction", label: t("list.filter.direction"), type: "enum", options: [{ value: "export", label: t("direction.export") }, { value: "import", label: t("direction.import") }], operators: ["in"], value: (r) => r.trade_direction, toQuery: (c) => (c.values.length === 1 ? { trade_direction: c.values[0] } : {}) },
      { id: "owner", label: t("list.filter.owner"), type: "user", options: people.people.map((p) => ({ value: p.id, label: p.name })), value: (r) => r.owner_user_id, toQuery: () => ({}) },
    ],
    [t, L, customers, people.people],
  );

  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "attention", label: t("list.quick.attention"), clauses: [{ field: "risk", op: "in", values: ["blocking", "watch"] }] },
      { id: "at_sea", label: t("list.quick.atSea"), clauses: [{ field: "phase", op: "in", values: ["in_transit"] }] },
      { id: "imports", label: t("list.quick.imports"), clauses: [{ field: "trade_direction", op: "in", values: ["import"] }] },
      { id: "mine", label: t("list.quick.mine"), clauses: [{ field: "owner", op: "in", values: ["me"] }] },
    ],
    [t],
  );

  const list = useListState<ShipmentRow>({ page: "shipments", fields, quickFilters: quick, defaults: { view: "list", group: null }, sortToQuery: () => ({}) });
  const query = useMemo(() => {
    const q = { ...list.apiQuery } as Record<string, unknown>;
    delete q.sort;
    delete q.group_by;
    delete q.include_archived;
    return q;
  }, [list.apiQuery]);
  const shipments = useShipmentList(query, { limit: 100 });

  // Owner ("Mine") isn't an API filter: applied to the loaded rows.
  const ownerClauses = list.clauses.filter((c) => c.field === "owner");
  const rows = useMemo(() => {
    const all = shipments.items ?? [];
    return ownerClauses.length ? all.filter((r) => matchAll(r, ownerClauses, fields, { me: me.data?.user_id ?? "" })) : all;
  }, [shipments.items, ownerClauses, fields, me.data?.user_id]);

  // Learn buyers for the filter as rows arrive.
  const seen = useMemo(() => {
    const m = new Map<string, { value: string; label: string; hint?: string }>();
    for (const r of shipments.items ?? []) if (!m.has(r.customer_id)) m.set(r.customer_id, { value: r.customer_id, label: r.customer_name ?? r.customer_id.slice(0, 8), hint: r.destination_country });
    return [...m.values()].sort((a, b) => a.label.localeCompare(b.label));
  }, [shipments.items]);
  const seenKey = seen.map((c) => c.value).join(",");
  useEffect(() => setCustomers(seen), [seenKey]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by ids
  const [bulk, setBulk] = useState<ShipmentRow[] | null>(null);
  const updateAny = useUpdateAnyShipment();

  const groups = useShipmentGroups();
  const group = groups.find((g) => g.id === list.group) ?? null;
  const boardGroup = group ?? groups[0];
  const ids = useMemo(() => new Set(rows.map((r) => r.id)), [rows]);
  const inView = useCallback((id: string) => ids.has(id), [ids]);

  const attention = rows.filter((r) => r.risk_level !== "on_track").length;
  const atSea = rows.filter((r) => r.phase === "in_transit").length;

  const switchView = (i: number) => list.set({ view: VIEWS[i] });
  useShortcut({ id: "shipments-view-1", keys: "1", group: "lists", label: t("list.shortcuts.view", { view: t("list.views.list") }), run: () => switchView(0) });
  useShortcut({ id: "shipments-view-2", keys: "2", group: "lists", label: t("list.shortcuts.view", { view: t("list.views.board") }), run: () => switchView(1) });
  useShortcut({ id: "shipments-view-3", keys: "3", group: "lists", label: t("list.shortcuts.view", { view: t("list.views.timeline") }), run: () => switchView(2) });
  useShortcut({ id: "shipments-view-4", keys: "4", group: "lists", label: t("list.shortcuts.view", { view: t("list.views.calendar") }), run: () => switchView(3) });
  useShortcut({ id: "shipments-view-5", keys: "5", group: "lists", label: t("list.shortcuts.view", { view: t("list.views.map") }), run: () => switchView(4) });

  const columns: TableColumn<ShipmentRow>[] = [
    { id: "ref", header: t("list.col.ref"), kind: "ref", value: (r) => r.ref, width: 116, card: "title", cell: (r) => <span className="mono font-medium text-ink">{r.ref}</span>, hideable: false },
    {
      id: "customer",
      header: t("list.col.customer"),
      kind: "party",
      value: (r) => r.customer_name ?? "",
      minWidth: 180,
      card: "subtitle",
      cell: (r) => (
        <span className="flex min-w-0 items-center gap-1.5">
          <Flag country={r.destination_country} size={14} />
          <span className="truncate">{r.customer_name ?? t("list.notStated")}</span>
          {r.trade_direction === "import" && <span className="shrink-0 rounded-full bg-action-tint px-1.5 text-[10.5px] font-semibold text-action">{t("direction.import")}</span>}
        </span>
      ),
    },
    { id: "route", header: t("list.col.route"), value: (r) => `${r.pol ?? ""}${r.pod ?? ""}`, width: 150, card: "meta", cell: (r) => <span className="mono text-[12.5px] text-ink-3">{[r.pol ?? "—", r.pod ?? "—"].join(" → ")}</span> },
    { id: "tracks", header: t("list.col.tracks"), value: (r) => r.phase, width: 220, sortable: false, card: "hidden", cell: (r) => <TrackLanes tracks={r.tracks} onHold={r.status === "on_hold"} /> },
    { id: "risk", header: t("list.col.risk"), kind: "status", value: (r) => RISK_ORDER.indexOf(r.risk_level), minWidth: 200, card: "hidden", cell: (r) => <RiskChip level={r.risk_level} reasons={r.risk_reasons} variant="inline" refLabel={r.ref} /> },
    { id: "etd", header: t("list.col.etd"), kind: "date", value: (r) => r.etd ?? "", width: 100, card: "hidden", cell: (r) => (r.etd ? <span suppressHydrationWarning title={formatRelative(r.etd)} className="tabular-nums">{formatDate(r.etd)}</span> : <span className="text-ink-5">—</span>) },
    { id: "eta", header: t("list.col.eta"), kind: "date", value: (r) => r.eta ?? "", width: 100, card: "hidden", cell: (r) => (r.eta ? <span suppressHydrationWarning title={formatRelative(r.eta)} className="tabular-nums">{formatDate(r.eta)}</span> : <span className="text-ink-5">—</span>) },
    { id: "value", header: t("list.col.value"), kind: "money", align: "end", value: (r) => r.value_amount ?? "", width: 140, card: "hidden", money: (r) => (canSeeValue && r.value_amount && r.value_currency ? { amount: r.value_amount, currency: r.value_currency } : null), sum: canSeeValue, cell: (r) => (r.value_amount && r.value_currency ? <MoneyText amount={r.value_amount} currency={r.value_currency} size="sm" hidden={!canSeeValue} /> : <span className="text-ink-5">—</span>) },
    { id: "owner", header: t("list.col.owner"), value: (r) => people.nameOf(r.owner_user_id) ?? "", width: 130, hidden: true, card: "hidden", cell: (r) => <span className="truncate text-ink-3">{people.nameOf(r.owner_user_id) ?? "—"}</span> },
  ];

  const meta = (
    <span className="flex flex-wrap items-center gap-x-2">
      <span>{t("list.meta.active", { count: rows.length })}</span>
      {attention > 0 && <span className="text-warn-ink">· {t("list.meta.attention", { count: attention })}</span>}
      {atSea > 0 && <span>· {t("list.meta.atSea", { count: atSea })}</span>}
    </span>
  );

  return (
    <>
      <ListPage
        list={list}
        screen="SHP-01"
        title={t("list.title")}
        noun={t("noun.other")}
        count={rows.length}
        meta={meta}
        views={[...VIEWS]}
        primaryAction={canWrite ? { label: t("list.new"), onClick: () => setCreating(true), shortcut: "N" } : null}
        importAction={canWrite ? { href: "/import?kind=shipments" } : null}
        exportResource="shipments"
        exportColumns={columns.filter((c) => c.id !== "tracks").map((c) => ({ key: c.id, label: c.header }))}
        archivable={false}
        groupOptions={GROUP_IDS.map((id) => ({ id, label: groups.find((g) => g.id === id)!.label }))}
        sortOptions={[
          { id: "etd", label: t("list.col.etd") },
          { id: "eta", label: t("list.col.eta") },
          { id: "risk", label: t("list.col.risk") },
          { id: "ref", label: t("list.col.ref") },
        ]}
        searchPlaceholder={t("list.search")}
        loading={shipments.query.isLoading}
        error={shipments.query.error}
        onRetry={() => shipments.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("list.empty.title"), body: t("list.empty.body"), primary: canWrite ? { label: t("list.new"), onClick: () => setCreating(true) } : null }}
        toolbarExtra={
          purser.enabled ? (
            <button type="button" onClick={() => shell.openAssist("purser")} className="press inline-flex h-8 items-center gap-1.5 rounded-full border border-line bg-panel px-3 text-[12.5px] text-ink-3 hover:bg-subtle hover:text-ink max-md:hidden">
              <AiMark size={12} />
              {t("list.askPurser")}
            </button>
          ) : undefined
        }
      >
        {(view) =>
          view === "board" ? (
            <BoardView rows={rows} group={boardGroup} canWrite={canWrite} canSeeValue={canSeeValue} loading={shipments.query.isLoading} />
          ) : view === "timeline" ? (
            <TimelineView filter={inView} />
          ) : view === "calendar" ? (
            <CalendarView filter={inView} />
          ) : view === "map" ? (
            <MapView filter={inView} onOpen={(ref) => router.push(`/shipments/${ref}`)} />
          ) : (
            <DataTable
              label={t("list.title")}
              list={list}
              rows={rows}
              columns={columns}
              getRowId={(r) => r.id}
              groups={groups}
              sorting="client"
              rowHref={(r) => toCard(r).href}
              hasMore={shipments.hasMore}
              loadingMore={shipments.isLoadingMore}
              onLoadMore={shipments.loadMore}
              renderCard={(r) => <ShipmentCard row={r} canSeeValue={canSeeValue} link={false} />}
              rowMuted={(r) => r.status === "closed" || r.status === "cancelled"}
              persistKey="shipments"
              selectable={canWrite}
              bulkActions={canWrite ? [{ id: "owner", label: t("list.bulk.assign"), run: (sel) => setBulk(sel) }] : undefined}
            />
          )
        }
      </ListPage>
      <NewShipmentDialog open={newOpen} onClose={closeNew} />
      <BulkEditDialog
        open={!!bulk}
        onClose={() => setBulk(null)}
        rows={bulk ?? []}
        noun={t("noun.other")}
        rowLabel={(r) => r.ref}
        fields={[{ id: "owner_user_id", label: t("list.col.owner"), type: "select", options: people.people.map((p) => ({ value: p.id, label: p.name })), clearable: true }]}
        apply={(r, _field, value) => updateAny.mutateAsync({ id: r.id, version: r.version, body: { owner_user_id: value } })}
      />
    </>
  );
}
