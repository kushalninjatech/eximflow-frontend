"use client";

// SO-01 Sales orders — every order by status, with shipped vs balance per order.
import { useMemo } from "react";
import { cn } from "@/lib/cn";
import { Board, type BoardColumn } from "@/components/views";
import { ListPage, DataTable, DateText, NotStated, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { RefChip, Tooltip } from "@/components/ui";
import { SALES_ROUTES, statusTone, type SalesOrder, type SalesOrderRow } from "@/lib/api/sales";
import { fulfilmentSummary, useFulfilments, useSalesOrderBoard, useSalesOrders } from "@/lib/api/sales-orders";
import { loadBuyerOptions, serverQuery } from "../list-query";
import { useStageMoves } from "../stage-moves";
import { Amount, BuyerChip, CurrencyTotals, SalesStatus, useSalesAccess, useSalesT, useSalesTx } from "../shared";

const STATUSES = ["draft", "pi_issued", "confirmed", "partially_shipped", "shipped", "closed", "cancelled"] as const;
const METHODS = ["advance", "mixed", "lc_sight", "lc_usance", "cad", "dp", "da", "open_account"] as const;

/** Shipped-vs-balance bar for one order, by value. */
export function ShippedBar({ share, shipped, balance, className }: { share: number | null; shipped?: { amount: string; currency: string } | null; balance?: { amount: string; currency: string } | null; className?: string }) {
  const t = useSalesT();
  if (share === null) return <span className={cn("text-[12px] text-ink-5", className)}>—</span>;
  const pct = Math.round(share * 100);
  return (
    <Tooltip content={shipped && balance ? t("order.shippedOf", { shipped: `${shipped.amount} ${shipped.currency}`, balance: `${balance.amount} ${balance.currency}` }) : `${pct}%`}>
      <span className={cn("inline-flex w-full min-w-[96px] items-center gap-2", className)}>
        <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={t("order.shippedPct", { pct })}>
          <span className={cn("block h-full rounded-full", pct >= 100 ? "bg-ok" : "bg-action")} style={{ width: `${pct}%` }} />
        </span>
        <span className="w-9 text-end text-[12px] tabular-nums text-ink-3">{pct}%</span>
      </span>
    </Tooltip>
  );
}

export function SalesOrdersScreen() {
  const t = useSalesT();
  const tx = useSalesTx();
  const access = useSalesAccess();
  const moves = useStageMoves();

  const fields = useMemo<FilterField<SalesOrderRow>[]>(
    () => [
      { id: "status", label: t("cols.status"), type: "enum", options: STATUSES.map((s) => ({ value: s, label: tx(`status.${s}`), tone: statusTone(s) })), value: (r) => r.status },
      { id: "buyer", label: t("fields.buyer"), type: "ref", param: "customer_id", loadOptions: loadBuyerOptions, value: (r) => r.customer_id },
      { id: "payment_method", label: t("fields.paymentMethod"), type: "enum", options: METHODS.map((m) => ({ value: m, label: tx(`paymentMethod.${m}`) })), value: (r) => r.payment_method },
      { id: "total", label: t("fields.total"), type: "money", value: (r) => r.total_amount, group: t("filters.money") },
      { id: "latest_ship", label: t("fields.latestShipDate"), type: "date", value: (r) => r.latest_ship_date, group: t("filters.dates") },
      { id: "currency", label: t("fields.currency"), type: "text", value: (r) => r.currency },
    ],
    [t, tx],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "open", label: t("quick.open"), clauses: [{ field: "status", op: "in", values: ["draft", "pi_issued", "confirmed", "partially_shipped", "shipped"] }] },
      { id: "ship_soon", label: t("quick.shipSoon"), clauses: [{ field: "latest_ship", op: "next_days", values: ["14"] }] },
      { id: "to_confirm", label: t("quick.toConfirm"), clauses: [{ field: "status", op: "in", values: ["draft", "pi_issued"] }] },
    ],
    [t],
  );
  const list = useListState<SalesOrderRow>({ page: "sales-orders", fields, quickFilters: quick, defaults: { sort: [{ id: "updated", desc: true }] }, sortToQuery: () => ({}) });
  const sq = serverQuery(list);
  const isBoard = list.view === "board";
  const rows = useSalesOrders({ q: sq.q ?? null, status: sq.status as SalesOrderRow["status"][] | undefined, customer_id: sq.customer_id ?? null, limit: 50 }, { enabled: !isBoard });
  const board = useSalesOrderBoard({ q: sq.q ?? null, customer_id: sq.customer_id ?? null, group_by: "stage", show_empty: true }, { enabled: isBoard });
  const shown = useMemo(() => list.apply(rows.items, { search: (r) => `${r.ref} ${r.customer_name ?? ""} ${r.customer_po_number ?? ""} ${r.pi_number ?? ""}` }), [rows.items, list]);

  // The list carries no shipped quantities: read fulfilment for the orders that can have shipments (gap noted in the spec).
  const shippable = useMemo(() => shown.filter((r) => ["confirmed", "partially_shipped", "shipped", "closed"].includes(r.status)).slice(0, 60), [shown]);
  const fulfil = useFulfilments(shippable.map((r) => r.id));
  const shareOf = (r: SalesOrderRow) => {
    const i = shippable.findIndex((x) => x.id === r.id);
    const f = i >= 0 ? fulfil[i]?.data : undefined;
    if (!f) return null;
    // The summary needs line prices; rows carry totals only, so value shipped uses the order total by share of quantity.
    const lines = f.lines.map((l) => ({ id: l.line_id, unit_price: "1", discount_pct: "0" }));
    return fulfilmentSummary(f, { lines: lines as unknown as SalesOrder["lines"], currency: r.currency });
  };

  const columns: TableColumn<SalesOrderRow>[] = [
    { id: "ref", header: t("cols.ref"), kind: "ref", value: (r) => r.ref, cell: (r) => <RefChip value={r.ref} href={SALES_ROUTES.order(r.id)} size="sm" />, card: "title", hideable: false },
    { id: "buyer", header: t("fields.buyer"), kind: "party", value: (r) => r.customer_name, cell: (r) => <BuyerChip id={r.customer_id} name={r.customer_name} size="sm" />, card: "subtitle" },
    { id: "status", header: t("cols.status"), kind: "status", value: (r) => r.status, cell: (r) => <SalesStatus status={r.status} />, card: "badge" },
    { id: "po", header: t("fields.buyerPo"), value: (r) => r.customer_po_number, cell: (r) => (r.customer_po_number ? <span className="mono text-[12.5px]">{r.customer_po_number}</span> : <NotStated />), card: "hidden" },
    { id: "pi", header: t("fields.piNumber"), value: (r) => r.pi_number, cell: (r) => (r.pi_number ? <span className="mono text-[12.5px]">{r.pi_number}</span> : <span className="text-ink-5">—</span>), card: "meta" },
    { id: "total", header: t("fields.total"), kind: "money", value: (r) => r.total_amount, cell: (r) => <Amount amount={r.total_amount} currency={r.currency} size="sm" />, card: "meta" },
    {
      id: "shipped",
      header: t("cols.shipped"),
      width: 150,
      value: (r) => shareOf(r)?.shippedShare ?? null,
      cell: (r) => {
        const s = shareOf(r);
        return ["draft", "pi_issued", "cancelled"].includes(r.status) ? <span className="text-[12px] text-ink-5">—</span> : <ShippedBar share={s?.shippedShare ?? null} />;
      },
      card: "meta",
    },
    { id: "latest_ship", header: t("fields.latestShipDate"), kind: "date", value: (r) => r.latest_ship_date, cell: (r) => (r.latest_ship_date ? <DateText value={r.latest_ship_date} mode="relative" /> : <NotStated />), card: "hidden" },
    { id: "method", header: t("fields.paymentMethod"), value: (r) => r.payment_method, cell: (r) => (r.payment_method ? <span className="text-[12.5px] text-ink-3">{tx(`paymentMethod.${r.payment_method}`)}</span> : <NotStated />), card: "hidden" },
    { id: "updated", header: t("pipeline.updated"), kind: "date", value: (r) => r.updated_at, cell: (r) => <DateText value={r.updated_at} mode="relative" />, hidden: true, card: "hidden" },
  ];

  const boardColumns = useMemo<BoardColumn<SalesOrderRow>[]>(
    () =>
      STATUSES.filter((s) => s !== "cancelled" && s !== "closed").map((s) => {
        const g = board.data?.groups.find((x) => x.key === s);
        return {
          key: s,
          label: tx(`status.${s}`),
          items: list.apply(g?.items ?? [], { search: (r) => `${r.ref} ${r.customer_name ?? ""}` }),
          glyph: <span aria-hidden="true" className={statusTone(s) === "ok" ? "size-2 rounded-full bg-ok" : statusTone(s) === "warn" ? "size-2 rounded-full bg-warn" : "size-2 rounded-full bg-action"} />,
          meta: g?.totals.length ? <CurrencyTotals totals={g.totals} className="text-[11.5px] text-ink-4" max={2} /> : undefined,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nonce resets cancelled drops
    [board.data, list, tx, moves.nonce],
  );

  const loading = isBoard ? board.isLoading : rows.query.isLoading;
  return (
    <>
      <ListPage
        list={list}
        screen="SO-01"
        title={t("titles.orders")}
        noun={t("nouns.orders")}
        count={isBoard ? (board.data?.groups.reduce((n, g) => n + g.count, 0) ?? null) : shown.length}
        views={["list", "board"]}
        primaryAction={access.canWrite ? { label: t("actions.newQuotation"), href: `${SALES_ROUTES.quotations}?new=1` } : null}
        exportResource="sales_orders"
        exportColumns={[
          { key: "ref", label: t("cols.ref") },
          { key: "customer_name", label: t("fields.buyer") },
          { key: "status", label: t("cols.status") },
          { key: "total_amount", label: t("fields.total") },
          { key: "pi_number", label: t("fields.piNumber") },
        ]}
        archivable={false}
        sortOptions={[
          { id: "updated", label: t("pipeline.updated") },
          { id: "latest_ship", label: t("fields.latestShipDate") },
          { id: "total", label: t("fields.total") },
          { id: "ref", label: t("cols.ref") },
        ]}
        loading={loading}
        error={isBoard ? board.error : rows.query.error}
        onRetry={() => (isBoard ? board.refetch() : rows.query.refetch())}
        isEmpty={!loading && (isBoard ? (board.data?.groups.every((g) => g.count === 0) ?? false) : shown.length === 0)}
        empty={{ title: t("order.emptyTitle"), body: t("empty.orders"), primary: access.canWrite ? { label: t("actions.newQuotation"), href: `${SALES_ROUTES.quotations}?new=1` } : null }}
      >
        {(view) =>
          view === "board" ? (
            <Board
              label={t("titles.orders")}
              columns={boardColumns}
              getId={(r) => r.id}
              getLabel={(r) => `${r.ref} · ${r.customer_name ?? ""}`}
              href={(r) => SALES_ROUTES.order(r.id)}
              move={moves.canMove ? { check: (r, f, to) => moves.check({ kind: "sales_order", id: r.id, ref: r.ref, version: r.version }, f, to), onMove: (r, f, to) => moves.onMove({ kind: "sales_order", id: r.id, ref: r.ref, version: r.version }, f, to) } : undefined}
              lockedReason={moves.canMove ? undefined : t("common.readOnlyRole")}
              emptyText={t("pipeline.emptyColumn")}
              renderCard={(r) => (
                <>
                  <span className="flex items-center justify-between gap-2">
                    <span className="mono text-[12px] font-medium text-ink-3">{r.ref}</span>
                    <Amount amount={r.total_amount} currency={r.currency} size="sm" />
                  </span>
                  <span className="line-clamp-2 text-[13px] font-medium leading-tight">{r.customer_name}</span>
                  <span className="flex items-center justify-between gap-2 text-[12px] text-ink-4">
                    <span className="mono">{r.pi_number ?? t("order.noPi")}</span>
                    {r.latest_ship_date && <DateText value={r.latest_ship_date} />}
                  </span>
                </>
              )}
            />
          ) : (
            <DataTable
              label={t("titles.orders")}
              list={list}
              rows={shown}
              columns={columns}
              getRowId={(r) => r.id}
              sorting="client"
              rowHref={(r) => SALES_ROUTES.order(r.id)}
              rowMuted={(r) => r.status === "cancelled" || r.status === "closed"}
              rowActions={(r) => [
                { id: "open", label: t("common.open"), href: SALES_ROUTES.order(r.id) },
                { id: "proforma", label: t("titles.proforma"), href: SALES_ROUTES.proforma(r.id) },
              ]}
              hasMore={rows.hasMore}
              loadingMore={rows.isLoadingMore}
              onLoadMore={() => void rows.loadMore()}
              persistKey="sales-orders"
            />
          )
        }
      </ListPage>
      {moves.dialog}
    </>
  );
}
