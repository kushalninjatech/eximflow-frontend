"use client";

// GRN-01 Goods receipts (the list the nav's "Goods receipts" opens; the receipt itself is the GRN-01 dialog)
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { DataTable, DateText, ListPage, StatusText, useListState, type FilterField, type TableColumn } from "@/components/patterns";
import { RefChip } from "@/components/ui";
import { useShortcut } from "@/components/shell/shortcuts";
import { useT } from "@/lib/i18n";
import type { GoodsReceipt } from "@/lib/api/stock";
import { useGoodsReceipts, useWarehouses } from "@/lib/api/stock/hooks";
import { useLooseT, usePermSet } from "@/components/products/shared";
import { ReceiptDialog } from "./receipt-dialog";

export function GoodsReceiptsScreen() {
  const t = useT("purchasing");
  const lt = useLooseT("purchasing");
  const params = useSearchParams();
  const { perms } = usePermSet();
  const canWrite = perms.has("trade:write");
  const [receiving, setReceiving] = useState(params.get("new") === "1");
  const warehouses = useWarehouses();
  const fields = useMemo<FilterField<GoodsReceipt>[]>(
    () => [
      { id: "status", label: t("grnList.status"), type: "enum", options: ["posted", "reversed"].map((s) => ({ value: s, label: lt(`receipt.${s}`) })), value: (r) => r.status },
      { id: "warehouse", label: t("grn.warehouse"), type: "enum", options: (warehouses.data ?? []).map((w) => ({ value: w.id, label: w.name })), value: (r) => r.warehouse_id },
      { id: "received_on", label: t("grn.receivedOn"), type: "date", value: (r) => r.received_on },
    ],
    [t, lt, warehouses.data],
  );
  const list = useListState<GoodsReceipt>({ page: "goods-receipts", fields, defaults: { sort: [{ id: "received_on", desc: true }] }, sortToQuery: () => ({}) });
  const receipts = useGoodsReceipts({});
  const rows = useMemo(() => list.apply(receipts.items, { search: (r) => `${r.ref} ${r.purchase_order_ref} ${r.supplier_name} ${r.lines.map((l) => `${l.sku} ${l.lot_no ?? ""}`).join(" ")}` }), [list, receipts.items]);
  useShortcut(canWrite ? { id: "grn-new", keys: "n", group: "lists", label: t("grnList.new"), run: () => setReceiving(true) } : null);

  const columns = useMemo<TableColumn<GoodsReceipt>[]>(
    () => [
      { id: "ref", header: t("grnList.ref"), kind: "ref", width: 140, hideable: false, value: (r) => r.ref, cell: (r) => <span className="mono text-[13px] font-medium text-ink">{r.ref}</span>, card: "title" },
      { id: "received_on", header: t("grn.receivedOn"), kind: "date", width: 130, value: (r) => r.received_on, cell: (r) => <DateText value={r.received_on} />, card: "meta" },
      { id: "po", header: t("grnList.po"), width: 140, value: (r) => r.purchase_order_ref, cell: (r) => <RefChip value={r.purchase_order_ref} href={`/purchasing/orders/${r.purchase_order_id}?tab=receipts`} size="sm" />, card: "subtitle" },
      { id: "supplier", header: t("list.supplier"), minWidth: 200, value: (r) => r.supplier_name, card: "subtitle" },
      { id: "warehouse", header: t("grn.warehouse"), width: 180, value: (r) => r.warehouse_name, card: "hidden" },
      {
        id: "lots",
        header: t("grnList.lots"),
        minWidth: 200,
        value: (r) => r.lines.length,
        cell: (r) => (
          <span className="flex flex-wrap gap-1">
            {r.lines
              .filter((l) => l.lot_id)
              .map((l) => (
                <Link key={l.id} href={`/stock/lots/${l.lot_id}`} onClick={(e) => e.stopPropagation()} className="mono rounded-chip border border-hairline bg-subtle px-1.5 py-0.5 text-[11.5px] text-ink-2 hover:text-ink">
                  {l.lot_no}
                </Link>
              ))}
          </span>
        ),
        card: "hidden",
      },
      { id: "status", header: t("grnList.status"), width: 110, value: (r) => r.status, cell: (r) => <StatusText tone={r.status === "posted" ? "ok" : "neutral"}>{lt(`receipt.${r.status}`)}</StatusText>, card: "badge" },
    ],
    [t, lt],
  );

  return (
    <>
      <ListPage
        list={list}
        screen="GRN-01"
        title={t("grnList.title")}
        noun={t("grnList.noun")}
        count={rows.length}
        primaryAction={canWrite ? { label: t("grnList.new"), onClick: () => setReceiving(true), shortcut: "N" } : null}
        archivable={false}
        sortOptions={[{ id: "received_on", label: t("grn.receivedOn") }, { id: "ref", label: t("grnList.ref") }]}
        searchPlaceholder={t("grnList.search")}
        loading={receipts.query.isLoading}
        error={receipts.query.error}
        onRetry={() => void receipts.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: t("grnList.emptyTitle"), body: t("grnList.emptyBody") }}
      >
        <DataTable
          label={t("grnList.title")}
          list={list}
          rows={rows}
          columns={columns}
          getRowId={(r) => r.id}
          sorting="client"
          rowHref={(r) => `/purchasing/orders/${r.purchase_order_id}?tab=receipts`}
          rowMuted={(r) => r.status === "reversed"}
          hasMore={receipts.hasMore}
          loadingMore={receipts.isLoadingMore}
          onLoadMore={() => void receipts.loadMore()}
          persistKey="goods-receipts"
          renderCard={(r) => (
            <span className="flex min-w-0 flex-col gap-1">
              <span className="flex items-center justify-between gap-2">
                <span className="mono text-[12px] font-medium text-ink-3">{r.ref}</span>
                <StatusText tone={r.status === "posted" ? "ok" : "neutral"}>{lt(`receipt.${r.status}`)}</StatusText>
              </span>
              <span className="truncate text-[14px] font-medium text-ink">{r.supplier_name}</span>
              <span className="text-[12.5px] text-ink-3">
                {r.purchase_order_ref} · <DateText value={r.received_on} /> · {r.warehouse_name}
              </span>
            </span>
          )}
        />
      </ListPage>
      {receiving && <ReceiptDialog onClose={() => setReceiving(false)} />}
    </>
  );
}
