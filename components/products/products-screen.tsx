"use client";

// PRD-01 Products
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Board, type BoardColumn } from "@/components/views";
import { DataTable, DateText, ListPage, NotStated, useListState, type BulkAction, type FilterField, type GroupDef, type QuickFilter, type TableColumn } from "@/components/patterns";
import { ArchiveDialog } from "@/components/patterns";
import { Flag, IconArchive, Pill, RefChip, Tag, countryName, unitLabel } from "@/components/ui";
import { usePaletteAction } from "@/components/shell/palette-actions";
import { useShortcut } from "@/components/shell/shortcuts";
import { useT } from "@/lib/i18n";
import { formatHs, hsChapter, productGuards, PRODUCT_CATEGORIES, toProductRow, type ProductGroupBy, type ProductRead } from "@/lib/api/products";
import { productsApi } from "@/lib/api/products";
import { useProductBoard, useProducts } from "@/lib/api/products/hooks";
import { NewProductDialog } from "./new-product-dialog";
import { useLooseT, usePermSet } from "./shared";

const BOARD_GROUPS: ProductGroupBy[] = ["category", "hs_chapter", "dg", "origin_country"];

function singleIn(clauses: { field: string; op: string; values: string[] }[], field: string): string | undefined {
  const c = clauses.find((x) => x.field === field && (x.op === "in" || x.op === "eq") && x.values.length === 1);
  return c?.values[0];
}

export function ProductsScreen() {
  const t = useT("products");
  const lt = useLooseT("products");
  const router = useRouter();
  const params = useSearchParams();
  const { perms } = usePermSet();
  const canWrite = perms.has("master:write");
  const canSeeArchived = perms.has("records:archived");
  const [creating, setCreating] = useState(params.get("new") === "1");
  const [archiving, setArchiving] = useState<ProductRead[] | null>(null);

  const fields = useMemo<FilterField<ProductRead>[]>(
    () => [
      { id: "category", label: t("fields.category"), type: "enum", options: PRODUCT_CATEGORIES.map((c) => ({ value: c, label: lt(`category.${c}`) })), value: (r) => r.category },
      { id: "is_dg", label: t("fields.dg"), type: "boolean", value: (r) => r.is_dg },
      { id: "hs_chapter", label: t("fields.hsChapter"), type: "text", value: (r) => hsChapter(r.hs_code) ?? "", operators: ["eq", "empty", "not_empty"] },
      { id: "origin_country", label: t("fields.origin"), type: "text", value: (r) => r.origin_country ?? "", operators: ["eq", "empty", "not_empty"] },
      { id: "unit", label: t("fields.unit"), type: "text", value: (r) => r.unit, operators: ["eq"] },
    ],
    [t, lt],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "dg", label: t("list.quickDg"), clauses: [{ field: "is_dg", op: "is_true", values: [] }] },
      { id: "no_hs", label: t("list.quickNoHs"), clauses: [{ field: "hs_chapter", op: "empty", values: [] }] },
      { id: "chemicals", label: lt("category.chemicals"), clauses: [{ field: "category", op: "in", values: ["chemicals"] }] },
      { id: "agri", label: lt("category.agri"), clauses: [{ field: "category", op: "in", values: ["agri"] }] },
    ],
    [t, lt],
  );
  const list = useListState<ProductRead>({ page: "products", fields, quickFilters: quick, defaults: { sort: [{ id: "sku", desc: false }] }, sortToQuery: () => ({}) });

  const isDgClause = list.clauses.find((c) => c.field === "is_dg");
  const query = {
    q: list.q || undefined,
    include_archived: list.archived || undefined,
    category: singleIn(list.clauses, "category") as ProductRead["category"] | undefined,
    is_dg: isDgClause ? isDgClause.op === "is_true" : undefined,
  };
  const products = useProducts(query);
  const groupBy = (BOARD_GROUPS.includes(list.group as ProductGroupBy) ? list.group : "category") as ProductGroupBy;
  const board = useProductBoard({ ...query, group_by: groupBy, show_empty: groupBy === "category" || groupBy === "dg" }, { enabled: list.view === "board" });
  const rows = useMemo(() => list.apply(products.items, { search: (r) => `${r.sku} ${r.name} ${r.hs_code ?? ""} ${r.cas_number ?? ""}` }), [list, products.items]);

  const openNew = () => setCreating(true);
  useShortcut(canWrite ? { id: "products-new", keys: "n", group: "lists", label: t("list.new"), run: openNew } : null);
  usePaletteAction(canWrite ? { id: "products-new", label: t("list.new"), keywords: t("list.newKeywords"), icon: "plus", run: openNew } : null);

  const columns = useMemo<TableColumn<ProductRead>[]>(
    () => [
      { id: "sku", header: t("fields.sku"), kind: "ref", width: 140, hideable: false, value: (r) => r.sku, cell: (r) => <RefChip value={r.sku} href={`/products/${r.id}`} size="sm" />, card: "title" },
      {
        id: "name",
        header: t("fields.name"),
        minWidth: 240,
        value: (r) => r.name,
        cell: (r) => (
          <span className="flex min-w-0 items-center gap-1.5">
            <span className="truncate">{r.name}</span>
            {r.variant_of_id && <Tag>{t("list.variant")}</Tag>}
          </span>
        ),
        card: "subtitle",
      },
      { id: "category", header: t("fields.category"), width: 120, value: (r) => r.category, cell: (r) => <span className="text-ink-2">{lt(`category.${r.category}`)}</span>, card: "meta" },
      { id: "hs", header: t("fields.hs"), width: 112, value: (r) => r.hs_code, cell: (r) => (r.hs_code ? <span className="mono tabular text-ink-2">{formatHs(r.hs_code)}</span> : <NotStated />), card: "meta" },
      { id: "dg", header: t("fields.dg"), width: 64, value: (r) => (r.is_dg ? 1 : 0), cell: (r) => (r.is_dg ? <Pill tone="warn">{t("list.dgPill")}</Pill> : <span className="text-ink-5" aria-label={t("dg.notDg")}>—</span>), card: "badge" },
      {
        id: "origin",
        header: t("fields.origin"),
        width: 88,
        value: (r) => r.origin_country,
        cell: (r) =>
          r.origin_country ? (
            <span className="inline-flex items-center gap-1.5" title={countryName(r.origin_country)}>
              <Flag country={r.origin_country} size={14} />
              <span className="mono text-[12.5px] text-ink-3">{r.origin_country}</span>
            </span>
          ) : (
            <NotStated />
          ),
        card: "meta",
      },
      { id: "unit", header: t("fields.unitShort"), width: 80, hidden: true, value: (r) => r.unit, cell: (r) => <span className="text-[12.5px] text-ink-3">{unitLabel(r.unit)}</span>, card: "hidden" },
      { id: "weight", header: t("fields.netWeightShort"), width: 120, align: "end", value: (r) => r.net_weight_per_unit, cell: (r) => { const row = toProductRow(r); return row.netWeight ? <span className="mono tabular text-ink-2">{row.netWeight.replace(/\S+$/, (u) => unitLabel(u))}</span> : <NotStated />; }, card: "hidden" },
      { id: "updated", header: t("fields.updated"), kind: "date", width: 120, value: (r) => r.updated_at, cell: (r) => <DateText value={r.updated_at} mode="relative" />, card: "hidden" },
    ],
    [t, lt],
  );

  const groups = useMemo<GroupDef<ProductRead>[]>(
    () => [
      { id: "category", label: t("fields.category"), value: (r) => r.category, labelOf: (k) => lt(`category.${k}`), order: [...PRODUCT_CATEGORIES] },
      { id: "hs_chapter", label: t("fields.hsChapter"), value: (r) => hsChapter(r.hs_code) ?? "none", labelOf: (k) => (k === "none" ? t("list.notStated") : t("list.chapter", { chapter: k })) },
      { id: "dg", label: t("fields.dg"), value: (r) => (r.is_dg ? "dg" : "not_dg"), labelOf: (k) => (k === "dg" ? t("list.dgGroup") : t("dg.notDg")) },
      { id: "origin_country", label: t("fields.origin"), value: (r) => r.origin_country ?? "none", labelOf: (k) => (k === "none" ? t("list.notStated") : countryName(k)) },
    ],
    [t, lt],
  );

  const boardColumns = useMemo<BoardColumn<ProductRead>[]>(
    () =>
      (board.data?.groups ?? []).map((g) => ({
        key: g.key,
        label: groupBy === "category" ? lt(`category.${g.key}`) : groupBy === "dg" ? (g.key === "dg" ? t("list.dgGroup") : t("dg.notDg")) : g.key === "none" ? t("list.notStated") : groupBy === "hs_chapter" ? t("list.chapter", { chapter: g.key }) : g.label,
        items: list.apply(g.items, { search: (r) => `${r.sku} ${r.name}` }),
        meta: <span className="mono text-[12px] text-ink-4">{g.count}</span>,
        glyph: groupBy === "origin_country" && g.key !== "none" ? <Flag country={g.key} size={12} /> : undefined,
      })),
    [board.data, groupBy, list, lt, t],
  );

  const bulkActions: BulkAction<ProductRead>[] = canWrite
    ? [
        {
          id: "archive",
          label: t("list.archive"),
          icon: <IconArchive size={14} />,
          tone: "danger",
          disabledReason: (rs) => (rs.some((r) => r.archived_at) ? t("list.alreadyArchived") : null),
          run: (rs, clear) => {
            setArchiving(rs);
            clear();
          },
        },
      ]
    : [];

  return (
    <>
      <ListPage
        list={list}
        screen="PRD-01"
        title={t("list.title")}
        noun={t("list.noun")}
        count={rows.length}
        views={["list", "board"]}
        primaryAction={canWrite ? { label: t("list.new"), onClick: openNew, shortcut: "N" } : null}
        importAction={canWrite ? { href: "/import?kind=products" } : null}
        exportResource="products"
        exportColumns={[
          { key: "sku", label: t("fields.sku") },
          { key: "name", label: t("fields.name") },
          { key: "category", label: t("fields.category") },
          { key: "hs_code", label: t("fields.hs") },
          { key: "is_dg", label: t("fields.dg") },
          { key: "origin_country", label: t("fields.origin") },
        ]}
        archivable={canSeeArchived}
        groupOptions={groups.map((g) => ({ id: g.id, label: g.label }))}
        sortOptions={[
          { id: "sku", label: t("fields.sku") },
          { id: "name", label: t("fields.name") },
          { id: "updated", label: t("fields.updated") },
        ]}
        searchPlaceholder={t("list.search")}
        loading={products.query.isLoading}
        error={products.query.error}
        onRetry={() => void products.query.refetch()}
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
              <Board
                label={t("list.title")}
                columns={boardColumns}
                getId={(p) => p.id}
                getLabel={(p) => `${p.sku} · ${p.name}`}
                href={(p) => `/products/${p.id}`}
                lockedReason={t("list.boardLocked")}
                emptyText={t("list.boardEmpty")}
                renderCard={(p) => (
                  <>
                    <span className="flex items-center justify-between gap-2">
                      <span className="mono text-[12px] font-medium text-ink-3">{p.sku}</span>
                      {p.is_dg && <Pill tone="warn">{t("list.dgPill")}</Pill>}
                    </span>
                    <span className="text-[13px] font-medium leading-tight text-ink">{p.name}</span>
                    <span className="flex items-center justify-between gap-2 text-[12px] text-ink-4">
                      <span className="mono">{p.hs_code ? formatHs(p.hs_code) : t("list.noHs")}</span>
                      {p.origin_country && (
                        <span className="inline-flex items-center gap-1">
                          <Flag country={p.origin_country} size={12} />
                          {p.origin_country}
                        </span>
                      )}
                    </span>
                  </>
                )}
              />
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
              rowHref={(r) => `/products/${r.id}`}
              rowMuted={(r) => !!r.archived_at}
              rowActions={(r) => {
                const g = productGuards(r, perms);
                return [
                  { id: "open", label: t("list.open"), href: `/products/${r.id}` },
                  { id: "prices", label: t("tabs.prices"), href: `/products/${r.id}/prices` },
                  ...(g.canArchive ? [{ id: "archive", label: t("list.archive"), tone: "danger" as const, separator: true, onSelect: () => setArchiving([r]) }] : []),
                ];
              }}
              bulkActions={bulkActions}
              selectable={canWrite}
              hasMore={products.hasMore}
              loadingMore={products.isLoadingMore}
              onLoadMore={() => void products.loadMore()}
              persistKey="products"
              renderCard={(r) => (
                <span className="flex min-w-0 flex-col gap-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="mono text-[12px] font-medium text-ink-3">{r.sku}</span>
                    {r.is_dg && <Pill tone="warn">{t("list.dgPill")}</Pill>}
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 text-[14px] font-medium leading-snug text-ink">
                    <span className="truncate">{r.name}</span>
                    {r.variant_of_id && <Tag>{t("list.variant")}</Tag>}
                  </span>
                  <span className="flex items-center gap-2 text-[12.5px] text-ink-4">
                    <span>{lt(`category.${r.category}`)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="mono">{r.hs_code ? formatHs(r.hs_code) : t("list.noHs")}</span>
                    {r.origin_country && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Flag country={r.origin_country} size={12} />
                          {r.origin_country}
                        </span>
                      </>
                    )}
                  </span>
                </span>
              )}
            />
          )
        }
      </ListPage>
      <NewProductDialog open={creating} onClose={() => {
        setCreating(false);
        if (params.get("new")) router.replace("/products");
      }} />
      {archiving && archiving.length > 0 && (
        <ArchiveDialog
          open
          onClose={() => setArchiving(null)}
          label={archiving.length === 1 ? archiving[0].sku : t("list.countProducts", { count: archiving.length })}
          noun={t("record.noun")}
          onConfirm={async () => {
            for (const p of archiving) await productsApi().archive(p.id, p.version);
            await products.query.refetch();
          }}
          dependentHref={(d, ref) => (d.subject_type === "purchase_order" ? `/purchasing/orders?q=${encodeURIComponent(ref)}` : d.subject_type === "price_list" ? `/price-lists?q=${encodeURIComponent(ref)}` : undefined)}
        />
      )}
    </>
  );
}
