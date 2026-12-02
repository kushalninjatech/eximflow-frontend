"use client";

// STK-01 Stock (opens GRN-01, STK-03 and opening stock)
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { DataTable, ListPage, useListState, type FilterField, type TableColumn } from "@/components/patterns";
import { RefChip, Segmented, unitLabel } from "@/components/ui";
import { useShortcut } from "@/components/shell/shortcuts";
import { useT } from "@/lib/i18n";
import { cmp } from "@/lib/api/products/decimal";
import { expiryState, stockByProduct, type Lot, type QcStatus, type StockRow } from "@/lib/api/stock";
import { useLots, useWarehouses } from "@/lib/api/stock/hooks";
import { useLooseT, usePermSet, useToday } from "@/components/products/shared";
import { ExpiryText, QcPill, Qty, qtyText } from "./common";
import { ReceiptDialog } from "./receipt-dialog";
import { AllocateDialog } from "./allocate-dialog";
import { OpeningStockDialog } from "./opening-stock-dialog";

const QC: QcStatus[] = ["pending", "passed", "on_hold", "failed"];

export function StockScreen() {
  const t = useT("purchasing");
  const lt = useLooseT("purchasing");
  const today = useToday();
  const params = useSearchParams();
  const { perms } = usePermSet();
  const canWrite = perms.has("trade:write");
  const [by, setBy] = useState<"product" | "lot">(params.get("by") === "lot" ? "lot" : "product");
  const [dialog, setDialog] = useState<null | "receive" | "opening" | { allocate: string | null }>(null);
  const warehouses = useWarehouses();

  const fields = useMemo<FilterField<Lot>[]>(
    () => [
      { id: "warehouse", label: t("stock.warehouse"), type: "enum", options: (warehouses.data ?? []).map((w) => ({ value: w.id, label: w.name })), value: (r) => r.warehouse_id },
      { id: "qc", label: t("stock.qc"), type: "enum", options: QC.map((q) => ({ value: q, label: lt(`qc.${q}`) })), value: (r) => r.qc_status },
      { id: "expiry", label: t("stock.expiry"), type: "date", value: (r) => r.expiry_date },
    ],
    [t, lt, warehouses.data],
  );
  const list = useListState<Lot>({
    page: "stock",
    fields,
    quickFilters: [
      { id: "expiring", label: t("stock.quickExpiring"), clauses: [{ field: "expiry", op: "next_days", values: ["90"] }] },
      { id: "waiting_qc", label: lt("qc.pending"), clauses: [{ field: "qc", op: "in", values: ["pending"] }] },
      { id: "released", label: lt("qc.passed"), clauses: [{ field: "qc", op: "in", values: ["passed"] }] },
    ],
    defaults: { sort: [{ id: "product", desc: false }] },
    sortToQuery: () => ({}),
  });
  const lots = useLots({ q: list.q || undefined, limit: 200 });
  const lotRows = useMemo(() => list.apply(lots.items, { search: (r) => `${r.lot_no} ${r.batch_no ?? ""} ${r.sku} ${r.product_name}` }).filter((l) => cmp(l.quantity_on_hand, 0) > 0 || list.archived), [list, lots.items]);
  const productRows = useMemo(() => stockByProduct(lotRows, today), [lotRows, today]);

  useShortcut(canWrite ? { id: "stock-receive", keys: "r", group: "lists", label: t("stock.receive"), run: () => setDialog("receive") } : null);

  const productColumns = useMemo<TableColumn<StockRow>[]>(
    () => [
      { id: "sku", header: t("stock.sku"), kind: "ref", width: 140, hideable: false, value: (r) => r.sku, cell: (r) => <RefChip value={r.sku} href={`/products/${r.product_id}`} size="sm" />, card: "title" },
      { id: "product", header: t("stock.product"), minWidth: 200, value: (r) => r.product_name, card: "subtitle" },
      { id: "on_hand", header: t("stock.onHand"), width: 120, align: "end", value: (r) => r.on_hand, cell: (r) => <Qty value={r.on_hand} unit={r.unit} />, card: "meta" },
      { id: "reserved", header: t("stock.reserved"), width: 110, align: "end", value: (r) => r.reserved, cell: (r) => <Qty value={r.reserved} unit={r.unit} muted={r.reserved === "0"} />, card: "hidden" },
      { id: "free", header: t("stock.free"), width: 120, align: "end", value: (r) => r.free, cell: (r) => <Qty value={r.free} unit={r.unit} strong />, card: "badge" },
      { id: "lots", header: t("stock.lots"), width: 60, align: "end", value: (r) => r.lots, cell: (r) => <span className="mono tabular text-ink-3">{r.lots}</span>, card: "hidden" },
      { id: "expiry", header: t("stock.earliestExpiry"), width: 160, value: (r) => r.earliest_expiry, cell: (r) => <ExpiryText date={r.earliest_expiry} today={today} />, card: "meta" },
      { id: "not_released", header: t("stock.notReleased"), width: 130, align: "end", value: (r) => r.not_released, cell: (r) => (r.not_released !== "0" ? <span className="text-warn-ink"><Qty value={r.not_released} unit={r.unit} /></span> : <span className="text-ink-5">—</span>), card: "hidden" },
      { id: "expired", header: t("stock.expired"), width: 110, hidden: true, align: "end", value: (r) => r.expired, cell: (r) => (r.expired !== "0" ? <span className="text-block-ink"><Qty value={r.expired} unit={r.unit} /></span> : <span className="text-ink-5">—</span>), card: "hidden" },
      { id: "warehouses", header: t("stock.warehouses"), minWidth: 180, hidden: true, value: (r) => r.warehouses.join(", "), cell: (r) => <span className="truncate text-[12.5px] text-ink-3">{r.warehouses.join(", ")}</span>, card: "hidden" },
    ],
    [t, today],
  );

  const lotColumns = useMemo<TableColumn<Lot>[]>(
    () => [
      { id: "lot", header: t("stock.lot"), kind: "ref", width: 150, hideable: false, value: (r) => r.lot_no, cell: (r) => <RefChip value={r.lot_no} href={`/stock/lots/${r.id}`} size="sm" />, card: "title" },
      { id: "product", header: t("stock.product"), minWidth: 220, value: (r) => r.product_name, cell: (r) => (<span className="flex min-w-0 flex-col"><span className="truncate">{r.product_name}</span><span className="mono text-[11.5px] text-ink-4">{r.sku}</span></span>), card: "subtitle" },
      { id: "warehouse", header: t("stock.warehouse"), width: 170, value: (r) => r.warehouse_name, card: "hidden" },
      { id: "on_hand", header: t("stock.onHand"), width: 130, align: "end", value: (r) => r.quantity_on_hand, cell: (r) => <Qty value={r.quantity_on_hand} unit={r.unit} />, card: "meta" },
      { id: "reserved", header: t("stock.reserved"), width: 116, hidden: true, align: "end", value: (r) => r.quantity_reserved, cell: (r) => <Qty value={r.quantity_reserved} unit={r.unit} muted={r.quantity_reserved === "0"} />, card: "hidden" },
      { id: "free", header: t("stock.free"), width: 130, align: "end", value: (r) => r.quantity_free, cell: (r) => <Qty value={r.quantity_free} unit={r.unit} strong />, card: "hidden" },
      { id: "mfg", header: t("stock.mfg"), width: 110, hidden: true, value: (r) => r.mfg_date, cell: (r) => <span className="text-ink-3">{r.mfg_date ?? "—"}</span>, card: "hidden" },
      { id: "expiry", header: t("stock.expiry"), width: 170, value: (r) => r.expiry_date, cell: (r) => <ExpiryText date={r.expiry_date} today={today} />, card: "meta" },
      { id: "qc", header: t("stock.qc"), width: 130, value: (r) => r.qc_status, cell: (r) => <QcPill status={r.qc_status} />, card: "badge" },
      { id: "receipt", header: t("stock.receipt"), width: 130, value: (r) => r.goods_receipt_ref, cell: (r) => <span className="mono text-[12.5px] text-ink-3">{r.goods_receipt_ref ?? t("stock.opening")}</span>, card: "hidden" },
    ],
    [t, today],
  );

  return (
    <>
      <ListPage
        list={list}
        screen="STK-01"
        title={t("stock.title")}
        noun={by === "lot" ? t("stock.nounLots") : t("stock.nounProducts")}
        count={by === "lot" ? lotRows.length : productRows.length}
        meta={t("stock.meta", { expiring: lotRows.filter((l) => expiryState(l.expiry_date, today) === "expiring").length, waiting: lotRows.filter((l) => l.qc_status === "pending").length })}
        primaryAction={canWrite ? { label: t("stock.receive"), onClick: () => setDialog("receive"), shortcut: "R" } : null}
        moreActions={canWrite ? [{ id: "opening", label: t("stock.opening"), onSelect: () => setDialog("opening") }, { id: "allocate", label: t("stock.allocate"), onSelect: () => setDialog({ allocate: null }) }] : []}
        archivable={false}
        searchPlaceholder={t("stock.search")}
        toolbarExtra={
          <Segmented
            size="sm"
            label={t("stock.view")}
            value={by}
            onChange={setBy}
            items={[
              { key: "product", label: t("stock.byProduct") },
              { key: "lot", label: t("stock.byLot") },
            ]}
          />
        }
        loading={lots.query.isLoading}
        error={lots.query.error}
        onRetry={() => void lots.query.refetch()}
        isEmpty={by === "lot" ? lotRows.length === 0 : productRows.length === 0}
        empty={{ title: t("stock.emptyTitle"), body: t("stock.emptyBody") }}
      >
        {by === "lot" ? (
          <DataTable
            label={t("stock.byLot")}
            rows={lotRows}
            columns={lotColumns}
            getRowId={(r) => r.id}
            sorting="client"
            list={list}
            rowHref={(r) => `/stock/lots/${r.id}`}
            rowActions={(r) => [
              { id: "open", label: t("stock.openLot"), href: `/stock/lots/${r.id}` },
              ...(canWrite && r.qc_status === "passed" ? [{ id: "allocate", label: t("stock.allocate"), onSelect: () => setDialog({ allocate: r.product_id }) }] : []),
            ]}
            persistKey="stock-lots"
            renderCard={(r) => (
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="mono text-[12px] font-medium text-ink-3">{r.lot_no}</span>
                  <QcPill status={r.qc_status} />
                </span>
                <span className="truncate text-[14px] font-medium text-ink">{r.product_name}</span>
                <span className="flex items-center justify-between gap-2 text-[12.5px] text-ink-3">
                  <Qty value={r.quantity_free} unit={r.unit} strong />
                  <ExpiryText date={r.expiry_date} today={today} />
                </span>
              </span>
            )}
          />
        ) : (
          <DataTable
            label={t("stock.byProduct")}
            rows={productRows}
            columns={productColumns}
            getRowId={(r) => r.product_id}
            sorting="client"
            rowHref={(r) => `/stock?by=lot&q=${encodeURIComponent(r.sku)}`}
            rowActions={(r) => [
              { id: "lots", label: t("stock.showLots"), href: `/stock?by=lot&q=${encodeURIComponent(r.sku)}` },
              ...(canWrite && r.free !== "0" ? [{ id: "allocate", label: t("stock.allocate"), onSelect: () => setDialog({ allocate: r.product_id }) }] : []),
            ]}
            persistKey="stock-products"
            renderCard={(r) => (
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex items-center justify-between gap-2">
                  <span className="mono text-[12px] font-medium text-ink-3">{r.sku}</span>
                  <Qty value={r.free} unit={r.unit} strong />
                </span>
                <span className="truncate text-[14px] font-medium text-ink">{r.product_name}</span>
                <span className="flex items-center justify-between gap-2 text-[12.5px] text-ink-3">
                  <span>{t("stock.cardOnHand", { qty: qtyText(r.on_hand), unit: unitLabel(r.unit), lots: r.lots })}</span>
                  <ExpiryText date={r.earliest_expiry} today={today} />
                </span>
              </span>
            )}
          />
        )}
      </ListPage>
      {dialog === "receive" && <ReceiptDialog onClose={() => setDialog(null)} />}
      {dialog === "opening" && <OpeningStockDialog onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === "object" && <AllocateDialog productId={dialog.allocate} onClose={() => setDialog(null)} />}
    </>
  );
}
