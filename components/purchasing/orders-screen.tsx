"use client";

// PO-01 Purchase orders
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Board, type BoardColumn } from "@/components/views";
import { ArchiveDialog, DataTable, DateText, ListPage, useListState, type FilterField, type GroupDef, type QuickFilter, type TableColumn } from "@/components/patterns";
import { IconCheck, PartyChip, RefChip, Segmented, Tag, useToast } from "@/components/ui";
import { usePaletteAction } from "@/components/shell/palette-actions";
import { useShortcut } from "@/components/shell/shortcuts";
import { useT } from "@/lib/i18n";
import { canTransition, PO_STATUSES, purchasingApi, purchasingKeys, SALES_ORDERS, toPurchaseOrderRow, totalsByCurrency, type PurchaseOrderRead, type PurchaseOrderStatus } from "@/lib/api/purchasing";
import { usePurchaseOrderBoard, usePurchaseOrders } from "@/lib/api/purchasing/hooks";
import { useApiErrorText, useLooseT, usePermSet, useToday } from "@/components/products/shared";
import { Amount, CargoReady, PoStatus, PO_TONE } from "./common";

export function PurchaseOrdersScreen() {
  const t = useT("purchasing");
  const lt = useLooseT("purchasing");
  const today = useToday();
  const router = useRouter();
  const toast = useToast();
  const client = useQueryClient();
  const errorText = useApiErrorText("purchasing");
  const { perms } = usePermSet();
  const canWrite = perms.has("trade:write");
  const [cancelling, setCancelling] = useState<{ po: PurchaseOrderRead; resolve: (ok: boolean) => void } | null>(null);
  const [boardBy, setBoardBy] = useState<"stage" | "supplier">("stage");
  const [phoneStatus, setPhoneStatus] = useState<PurchaseOrderStatus | "all">("all");

  const fields = useMemo<FilterField<PurchaseOrderRead>[]>(
    () => [
      { id: "status", label: t("list.status"), type: "enum", options: PO_STATUSES.map((s) => ({ value: s, label: lt(`status.${s}`) })), value: (r) => r.status },
      { id: "supplier", label: t("list.supplier"), type: "text", operators: ["contains"], value: (r) => r.supplier_name ?? "" },
      { id: "sales_order", label: t("list.salesOrder"), type: "enum", options: SALES_ORDERS.map((s) => ({ value: s.id, label: s.ref })), value: (r) => r.sales_order_id ?? "" },
      { id: "currency", label: t("list.currency"), type: "text", operators: ["eq"], value: (r) => r.currency },
    ],
    [t, lt],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "open", label: t("list.quickOpen"), clauses: [{ field: "status", op: "in", values: ["draft", "issued", "acknowledged", "in_production", "ready", "dispatched"] }] },
      { id: "drafts", label: lt("status.draft"), clauses: [{ field: "status", op: "in", values: ["draft"] }] },
      { id: "awaiting", label: t("list.quickAwaitingAck"), clauses: [{ field: "status", op: "in", values: ["issued"] }] },
    ],
    [t, lt],
  );
  const list = useListState<PurchaseOrderRead>({ page: "purchase-orders", fields, quickFilters: quick, defaults: { sort: [{ id: "order_date", desc: true }] }, sortToQuery: () => ({}) });
  const statusClause = list.clauses.find((c) => c.field === "status" && c.op === "in");
  const soClause = list.clauses.find((c) => c.field === "sales_order" && c.op === "in" && c.values.length === 1);
  const query = { q: list.q || undefined, status: statusClause?.values as PurchaseOrderStatus[] | undefined, sales_order_id: soClause?.values[0] };
  const orders = usePurchaseOrders(query);
  const boardQuery = { ...query, group_by: boardBy, show_empty: boardBy === "stage" };
  const board = usePurchaseOrderBoard(boardQuery, { enabled: list.view === "board" });
  const rows = useMemo(() => list.apply(orders.items, { search: (r) => `${r.ref} ${r.supplier_name ?? ""}` }), [list, orders.items]);

  const newPo = () => router.push("/purchasing/orders/new");
  useShortcut(canWrite ? { id: "po-new", keys: "n", group: "lists", label: t("list.new"), run: newPo } : null);
  usePaletteAction(canWrite ? { id: "po-new", label: t("list.new"), keywords: t("list.newKeywords"), icon: "po", run: newPo } : null);

  const soRef = (id: string | null) => SALES_ORDERS.find((s) => s.id === id)?.ref ?? null;

  const columns = useMemo<TableColumn<PurchaseOrderRead>[]>(
    () => [
      { id: "ref", header: t("list.ref"), kind: "ref", width: 140, hideable: false, value: (r) => r.ref, cell: (r) => <RefChip value={r.ref} href={`/purchasing/orders/${r.id}`} size="sm" />, card: "title" },
      { id: "supplier", header: t("list.supplier"), minWidth: 200, value: (r) => r.supplier_name, cell: (r) => <PartyChip name={r.supplier_name ?? ""} size="sm" />, card: "subtitle" },
      { id: "status", header: t("list.status"), width: 140, value: (r) => r.status, cell: (r) => <PoStatus status={r.status} />, card: "badge" },
      { id: "so", header: t("list.salesOrder"), width: 126, value: (r) => soRef(r.sales_order_id), cell: (r) => (r.sales_order_id ? <RefChip value={soRef(r.sales_order_id) ?? ""} href={`/sales/orders/${r.sales_order_id}`} size="sm" /> : <span className="text-ink-5">—</span>), card: "hidden" },
      { id: "order_date", header: t("list.orderDate"), kind: "date", width: 116, value: (r) => r.order_date, cell: (r) => <DateText value={r.order_date} />, card: "hidden" },
      { id: "cargo", header: t("list.cargoReady"), width: 150, value: (r) => r.cargo_ready_date, cell: (r) => { const row = toPurchaseOrderRow(r, today); return <CargoReady date={r.cargo_ready_date} days={row.cargoReadyInDays} />; }, card: "meta" },
      { id: "ack", header: t("list.acknowledged"), width: 56, align: "end", value: (r) => (r.acknowledged_on ? 1 : 0), cell: (r) => (r.acknowledged_on ? <IconCheck size={15} className="text-ok-ink" aria-label={t("list.acknowledgedYes")} /> : <span className="text-ink-5">—</span>), card: "hidden" },
      {
        id: "total",
        header: t("list.total"),
        width: 176,
        align: "end",
        value: (r) => r.total_amount,
        cell: (r) => (
          <span className="flex items-center justify-end gap-2">
            {r.pricing_status === "incomplete" && r.costs_visible ? <Tag>{t("list.pricesMissing")}</Tag> : <Amount amount={r.total_amount} currency={r.currency} hidden={!r.costs_visible} />}
          </span>
        ),
        card: "meta",
      },
    ],
    [t, today],
  );

  const groups = useMemo<GroupDef<PurchaseOrderRead>[]>(
    () => [
      { id: "status", label: t("list.status"), value: (r) => r.status, labelOf: (k) => lt(`status.${k}`), order: [...PO_STATUSES] },
      { id: "supplier", label: t("list.supplier"), value: (r) => r.supplier_id, labelOf: (_k, r) => r.supplier_name ?? "" },
    ],
    [t, lt],
  );

  const columnsBoard = useMemo<BoardColumn<PurchaseOrderRead>[]>(
    () =>
      (board.data?.groups ?? []).map((g) => {
        const visible = g.items.some((i) => i.costs_visible);
        const totals = g.totals?.length ? g.totals : totalsByCurrency(g.items);
        return {
          key: g.key,
          label: boardBy === "stage" ? lt(`status.${g.key}`) : g.label,
          items: list.apply(g.items, { search: (r) => `${r.ref} ${r.supplier_name ?? ""}` }),
          glyph: boardBy === "stage" ? <span aria-hidden="true" className={`size-2 rounded-full ${PO_TONE[g.key as PurchaseOrderStatus] === "ok" ? "bg-ok" : PO_TONE[g.key as PurchaseOrderStatus] === "warn" ? "bg-warn" : PO_TONE[g.key as PurchaseOrderStatus] === "info" ? "bg-action" : PO_TONE[g.key as PurchaseOrderStatus] === "block" ? "bg-block" : "bg-ink-5"}`} /> : undefined,
          meta: visible && totals.length ? (
            <span className="flex flex-col items-end text-[11.5px] leading-tight text-ink-3">
              {totals.map((x) => (
                <Amount key={x.currency} amount={x.amount} currency={x.currency} />
              ))}
            </span>
          ) : undefined,
        };
      }),
    [board.data, boardBy, list, lt],
  );

  const move = async (po: PurchaseOrderRead, to: PurchaseOrderStatus, reason: string | null) => {
    try {
      await purchasingApi().transition(po.id, { to, reason }, po.version);
      toast(t("list.moved", { ref: po.ref, status: lt(`status.${to}`) }), { tone: "ok" });
    } catch (err) {
      toast(errorText(err), { tone: "block" });
      throw err;
    } finally {
      await client.invalidateQueries({ queryKey: purchasingKeys.all });
    }
  };

  return (
    <>
      <ListPage
        list={list}
        screen="PO-01"
        title={t("list.title")}
        noun={t("list.noun")}
        count={rows.length}
        views={["list", "board"]}
        primaryAction={canWrite ? { label: t("list.new"), href: "/purchasing/orders/new", shortcut: "N" } : null}
        archivable={perms.has("records:archived")}
        groupOptions={groups.map((g) => ({ id: g.id, label: g.label }))}
        sortOptions={[
          { id: "order_date", label: t("list.orderDate") },
          { id: "cargo", label: t("list.cargoReady") },
          { id: "ref", label: t("list.ref") },
        ]}
        searchPlaceholder={t("list.search")}
        toolbarExtra={
          list.view === "board" ? (
            <Segmented
              size="sm"
              label={t("list.boardBy")}
              value={boardBy}
              onChange={setBoardBy}
              items={[
                { key: "stage", label: t("list.byStatus") },
                { key: "supplier", label: t("list.bySupplier") },
              ]}
            />
          ) : undefined
        }
        loading={orders.query.isLoading}
        error={orders.query.error}
        onRetry={() => void orders.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("list.emptyTitle"), body: t("list.emptyBody") }}
      >
        {(view) =>
          view === "board" ? (
            board.isLoading ? (
              <div className="grid grid-cols-2 gap-3 md:grid-cols-4" aria-busy="true">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="skeleton h-56 rounded-card" />
                ))}
              </div>
            ) : (
              <>
                <div className="mb-3 md:hidden">
                  <Segmented
                    size="sm"
                    label={t("list.status")}
                    value={phoneStatus}
                    onChange={setPhoneStatus}
                    className="max-w-full"
                    items={[{ key: "all" as const, label: t("list.all") }, ...PO_STATUSES.slice(0, 6).map((s) => ({ key: s, label: lt(`status.${s}`), count: (board.data?.groups.find((g) => g.key === s)?.count ?? 0) }))]}
                  />
                </div>
                <Board
                  label={t("list.title")}
                  columns={boardBy === "stage" && phoneStatus !== "all" ? columnsBoard.filter((c) => c.key === phoneStatus) : columnsBoard}
                  getId={(p) => p.id}
                  getLabel={(p) => `${p.ref} · ${p.supplier_name ?? ""}`}
                  href={(p) => `/purchasing/orders/${p.id}`}
                  lockedReason={boardBy === "supplier" ? t("list.supplierLocked") : undefined}
                  move={
                    boardBy === "stage" && canWrite
                      ? {
                          check: (po, from, to) => (from === to || canTransition(from as PurchaseOrderStatus, to as PurchaseOrderStatus) ? null : lt("errors.bad_transition", { from: lt(`status.${from}`), to: lt(`status.${to}`) })),
                          onMove: (po, _from, to) => {
                            if (to === "cancelled") {
                              const p = new Promise<boolean>((resolve) => setCancelling({ po, resolve })).then((ok) => {
                                if (!ok) throw new Error(t("list.cancelAborted"));
                              });
                              return p;
                            }
                            return move(po, to as PurchaseOrderStatus, null);
                          },
                        }
                      : undefined
                  }
                  renderCard={(p) => {
                    const row = toPurchaseOrderRow(p, today);
                    return (
                      <>
                        <span className="flex items-center justify-between gap-2">
                          <span className="mono text-[12px] font-medium text-ink-3">{p.ref}</span>
                          {boardBy === "supplier" ? <PoStatus status={p.status} /> : p.pricing_status === "incomplete" && p.costs_visible ? <Tag>{t("list.pricesMissing")}</Tag> : null}
                        </span>
                        <span className="truncate text-[13px] font-medium leading-tight text-ink">{p.supplier_name}</span>
                        <span className="flex items-center justify-between gap-2 text-[12px] text-ink-4">
                          <CargoReady date={p.cargo_ready_date} days={row.cargoReadyInDays} />
                          <Amount amount={p.total_amount} currency={p.currency} hidden={!p.costs_visible} className="text-[12px]" />
                        </span>
                      </>
                    );
                  }}
                />
              </>
            )
          ) : (
            <DataTable
              label={t("list.title")}
              list={list}
              rows={rows}
              columns={columns}
              getRowId={(r) => r.id}
              groups={groups}
              sorting="client"
              rowHref={(r) => `/purchasing/orders/${r.id}`}
              rowMuted={(r) => !!r.archived_at || r.status === "cancelled"}
              rowActions={(r) => [
                { id: "open", label: t("list.open"), href: `/purchasing/orders/${r.id}` },
                { id: "preview", label: t("record.preview"), href: `/purchasing/orders/${r.id}/preview` },
              ]}
              hasMore={orders.hasMore}
              loadingMore={orders.isLoadingMore}
              onLoadMore={() => void orders.loadMore()}
              persistKey="purchase-orders"
              renderCard={(r) => {
                const row = toPurchaseOrderRow(r, today);
                return (
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="mono text-[12px] font-medium text-ink-3">{r.ref}</span>
                      <PoStatus status={r.status} />
                    </span>
                    <span className="truncate text-[14px] font-medium text-ink">{r.supplier_name}</span>
                    <span className="flex items-center justify-between gap-2 text-[12.5px] text-ink-4">
                      <CargoReady date={r.cargo_ready_date} days={row.cargoReadyInDays} />
                      {r.pricing_status === "incomplete" && r.costs_visible ? <Tag>{t("list.pricesMissing")}</Tag> : <Amount amount={r.total_amount} currency={r.currency} hidden={!r.costs_visible} />}
                    </span>
                  </span>
                );
              }}
            />
          )
        }
      </ListPage>
      {cancelling && (
        <ArchiveDialog
          open
          mode="cancel"
          reasonRequired
          onClose={() => {
            cancelling.resolve(false);
            setCancelling(null);
          }}
          label={cancelling.po.ref}
          noun={t("record.noun")}
          reasons={[t("record.reasonBuyerCancelled"), t("record.reasonSupplierCantSupply"), t("record.reasonDuplicate")]}
          onConfirm={async (reason) => {
            await move(cancelling.po, "cancelled", reason);
            cancelling.resolve(true);
            setCancelling(null);
          }}
        />
      )}
    </>
  );
}
