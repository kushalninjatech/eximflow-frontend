"use client";

// SAL-01 Sales pipeline — one board of the whole funnel (enquiries → quotations → sales orders) with value per stage.
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatMoneyCompact } from "@/lib/format";
import { Board, type BoardColumn } from "@/components/views";
import { ListPage, DataTable, DateText, usePhone, useListState, type FilterField, type TableColumn } from "@/components/patterns";
import { AiMark } from "@/components/ai";
import { MoneyText, Switch, Tooltip } from "@/components/ui";
import { useShortcut } from "@/components/shell/shortcuts";
import { usePaletteAction } from "@/components/shell/palette-actions";
import {
  PIPELINE_OPEN,
  PIPELINE_CLOSED,
  SALES_ROUTES,
  columnTone,
  pipelineView,
  usePipeline,
  usePipelineBoards,
  type PipelineKind,
  type RequirementRow,
  type QuotationRow,
  type SalesOrderRow,
} from "@/lib/api/sales";
import { NewEnquiryDialog } from "../enquiries/new-enquiry-dialog";
import { useStageMoves } from "../stage-moves";
import { loadBuyerOptions, serverQuery } from "../list-query";
import { Amount, BuyerChip, SalesStatus, ValidityText, useSalesAccess, useSalesT, useSalesTx } from "../shared";

export interface PipeItem {
  key: string;
  kind: PipelineKind;
  id: string;
  ref: string;
  status: string;
  customer_id: string | null;
  customer_name: string | null;
  amount: string | null;
  currency: string | null;
  updated_at: string;
  version: number;
  row: RequirementRow | QuotationRow | SalesOrderRow;
}

function toItems(kind: PipelineKind, groups: { key: string; items: (RequirementRow | QuotationRow | SalesOrderRow)[] }[] | undefined): PipeItem[] {
  return (groups ?? []).flatMap((g) =>
    g.items.map((r) => ({
      key: `${kind}:${r.id}`,
      kind,
      id: r.id,
      ref: kind === "quotation" && (r as QuotationRow).revision > 1 ? `${r.ref} r${(r as QuotationRow).revision}` : r.ref,
      status: r.status,
      customer_id: r.customer_id,
      customer_name: r.customer_name ?? null,
      amount: kind === "requirement" ? null : ((r as QuotationRow | SalesOrderRow).total_amount ?? null),
      currency: kind === "requirement" ? (r as RequirementRow).currency : (r as QuotationRow | SalesOrderRow).currency,
      updated_at: r.updated_at,
      version: r.version,
      row: r,
    })),
  );
}

const hrefOf = (i: Pick<PipeItem, "kind" | "id">) => (i.kind === "requirement" ? SALES_ROUTES.enquiry(i.id) : i.kind === "quotation" ? SALES_ROUTES.quotation(i.id) : SALES_ROUTES.order(i.id));

export function PipelineScreen() {
  const t = useSalesT();
  const tx = useSalesTx();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const access = useSalesAccess();
  const closed = params.get("closed") === "1";
  const [creating, setCreating] = useState(params.get("new") === "1");
  const moves = useStageMoves();

  const fields = useMemo<FilterField<PipeItem>[]>(
    () => [
      { id: "buyer", label: t("fields.buyer"), type: "ref", param: "customer_id", loadOptions: loadBuyerOptions, value: (r) => r.customer_id },
      { id: "kind", label: t("pipeline.kind"), type: "enum", options: (["requirement", "quotation", "sales_order"] as const).map((k) => ({ value: k, label: tx(`kinds.${k}`) })), value: (r) => r.kind },
      { id: "updated", label: t("pipeline.updated"), type: "date", value: (r) => r.updated_at.slice(0, 10), group: t("filters.dates") },
    ],
    [t, tx],
  );
  // Ten stage columns don't fit a phone: phones open on the list (cards); the board is one tap away.
  const phone = usePhone();
  const list = useListState<PipeItem>({ page: "sales-pipeline", fields, defaults: { view: phone ? "list" : "board" }, sortToQuery: () => ({}) });
  const sq = serverQuery(list);
  const pipeline = usePipeline({ customer_id: sq.customer_id ?? null, include_closed: closed });
  const boards = usePipelineBoards({ customer_id: sq.customer_id ?? null, q: sq.q ?? null, include_closed: closed });
  const view = pipeline.data ? pipelineView(pipeline.data) : null;

  const items = useMemo(
    () => list.apply([...toItems("requirement", boards.enquiries.data?.groups), ...toItems("quotation", boards.quotations.data?.groups), ...toItems("sales_order", boards.orders.data?.groups)], { search: (r) => `${r.ref} ${r.customer_name ?? ""}` }),
    [boards.enquiries.data, boards.quotations.data, boards.orders.data, list],
  );

  const kindKey = list.clauses.find((c) => c.field === "kind" && c.op === "in")?.values.join(",") ?? "";

  const columns = useMemo<BoardColumn<PipeItem>[]>(
    () =>
      (["requirement", "quotation", "sales_order"] as const)
        .filter((k) => !kindKey || kindKey.split(",").includes(k))
        .flatMap((k) => [...PIPELINE_OPEN[k], ...(closed ? PIPELINE_CLOSED[k] : [])].map((s) => ({ kind: k, status: s })))
        .map(({ kind, status }) => {
        const col = view?.columns.find((c) => c.kind === kind && c.status === status);
        const tone = columnTone({ kind, status });
        const label = `${tx(`kindShort.${kind}`)} · ${tx(`status.${status}`)}`;
        return {
          key: `${kind}:${status}`,
          label,
          items: items.filter((i) => i.kind === kind && i.status === status),
          glyph: <span aria-hidden="true" className={cn("size-2 rounded-full", tone === "ok" ? "bg-ok" : tone === "warn" ? "bg-warn" : tone === "info" ? "bg-action" : tone === "block" ? "bg-block" : "bg-ink-5")} />,
          meta:
            col?.value && col.value.amount !== "0" ? (
              <Tooltip
                content={
                  <span className="flex flex-col gap-0.5">
                    {col.totals.map((m) => (
                      <MoneyText key={m.currency} amount={m.amount} currency={m.currency} size="sm" />
                    ))}
                    {col.unconverted.length > 0 && <span className="text-[11.5px] opacity-80">{t("pipeline.unconverted", { currencies: col.unconverted.join(", ") })}</span>}
                  </span>
                }
              >
                <span className="mono text-[11.5px] text-ink-3">{formatMoneyCompact(col.value)}</span>
              </Tooltip>
            ) : undefined,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- nonce resets cancelled drops
    [items, view, closed, kindKey, t, tx, moves.nonce],
  );

  const setClosed = (on: boolean) => {
    const next = new URLSearchParams(params.toString());
    if (on) next.set("closed", "1");
    else next.delete("closed");
    router.replace(`${pathname}${next.toString() ? `?${next}` : ""}`, { scroll: false });
  };

  const newEnquiry = () => setCreating(true);
  useShortcut(access.canWrite ? { id: "sales-new-enquiry", keys: "c", group: "lists", label: t("actions.newEnquiry"), run: newEnquiry } : null);
  usePaletteAction(access.canWrite ? { id: "sales-new-enquiry", label: t("actions.newEnquiry"), keywords: t("palette.newEnquiryKw"), icon: "plus", run: newEnquiry } : null);

  const tableColumns: TableColumn<PipeItem>[] = [
    { id: "ref", header: t("cols.ref"), kind: "ref", value: (r) => r.ref, cell: (r) => <span className="mono text-[12.5px] font-medium text-ink">{r.ref}</span>, card: "title", hideable: false },
    { id: "kind", header: t("pipeline.kind"), value: (r) => r.kind, cell: (r) => <span className="text-[12.5px] text-ink-3">{tx(`kindOne.${r.kind}`)}</span>, card: "meta" },
    { id: "buyer", header: t("fields.buyer"), kind: "party", value: (r) => r.customer_name, cell: (r) => <BuyerChip id={r.customer_id} name={r.customer_name} size="sm" />, card: "subtitle" },
    { id: "status", header: t("cols.status"), kind: "status", value: (r) => r.status, cell: (r) => <SalesStatus status={r.status} />, card: "badge" },
    { id: "value", header: t("cols.value"), kind: "money", value: (r) => r.amount, cell: (r) => (r.amount ? <Amount amount={r.amount} currency={r.currency} size="sm" /> : <span className="text-ink-5">—</span>), card: "meta" },
    { id: "updated", header: t("pipeline.updated"), kind: "date", value: (r) => r.updated_at, cell: (r) => <DateText value={r.updated_at} mode="relative" />, card: "hidden" },
  ];

  const loading = pipeline.isLoading || boards.isLoading;
  const error = pipeline.error ?? boards.enquiries.error ?? boards.quotations.error ?? boards.orders.error;

  return (
    <>
      <ListPage
        list={list}
        screen="SAL-01"
        title={t("titles.pipeline")}
        noun={t("nouns.records")}
        count={items.length}
        views={["board", "list"]}
        archivable={false}
        primaryAction={access.canWrite ? { label: t("actions.newEnquiry"), onClick: newEnquiry, shortcut: "C" } : null}
        importAction={access.canWrite ? { href: "/import?kind=requirements" } : null}
        sortOptions={[
          { id: "updated", label: t("pipeline.updated") },
          { id: "value", label: t("cols.value") },
          { id: "ref", label: t("cols.ref") },
        ]}
        loading={loading}
        error={error}
        onRetry={() => {
          void pipeline.refetch();
          void boards.enquiries.refetch();
          void boards.quotations.refetch();
          void boards.orders.refetch();
        }}
        isEmpty={!loading && items.length === 0 && !list.isFiltered}
        empty={{ title: t("pipeline.emptyTitle"), body: t("empty.pipeline"), primary: access.canWrite ? { label: t("actions.newEnquiry"), onClick: newEnquiry } : null }}
        toolbarExtra={<Switch checked={closed} onChange={setClosed} label={t("pipeline.showClosed")} size="sm" />}
      >
        {(v) => (
          <div className="flex flex-col gap-4">
            {view && <PipelineSummary view={view} closed={closed} />}
            {v === "board" ? (
              <Board
                label={t("pipeline.boardLabel")}
                columns={columns}
                getId={(i) => i.key}
                getLabel={(i) => `${i.ref} · ${i.customer_name ?? t("common.prospect")}`}
                href={hrefOf}
                move={moves.canMove ? { check: moves.check, onMove: moves.onMove } : undefined}
                lockedReason={access.canWrite ? undefined : t("common.readOnlyRole")}
                emptyText={t("pipeline.emptyColumn")}
                renderCard={(i) => <PipeCard item={i} />}
              />
            ) : (
              <DataTable label={t("titles.pipeline")} list={list} rows={items} columns={tableColumns} getRowId={(r) => r.key} rowHref={hrefOf} sorting="client" persistKey="sales-pipeline" />
            )}
          </div>
        )}
      </ListPage>
      <NewEnquiryDialog open={creating} onClose={() => setCreating(false)} />
      {moves.dialog}
    </>
  );
}

function PipeCard({ item: i }: { item: PipeItem }) {
  const t = useSalesT();
  const tx = useSalesTx();
  const r = i.row;
  const readByAi = i.kind === "requirement" && (r as RequirementRow).source_channel !== "manual" && (r as RequirementRow).analysis && Object.keys((r as RequirementRow).analysis).length > 0;
  return (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="mono text-[12px] font-medium text-ink-3">{i.ref}</span>
        {i.amount ? <MoneyText amount={i.amount} currency={i.currency ?? "USD"} size="sm" compact /> : readByAi ? <AiMark size={13} title={t("ai.readByAi")} /> : null}
      </span>
      <span className="line-clamp-2 text-[13px] font-medium leading-tight">{i.customer_name ?? t("common.prospect")}</span>
      <span className="flex items-center justify-between gap-2 text-[12px] text-ink-4">
        {i.kind === "requirement" ? (
          <>
            <span>{tx(`source.${(r as RequirementRow).source_channel}`)}</span>
            <DateText value={(r as RequirementRow).received_at} mode="relative" />
          </>
        ) : i.kind === "quotation" ? (
          <>
            <span>{[(r as QuotationRow).incoterm, (r as QuotationRow).incoterm_place].filter(Boolean).join(" ") || t("common.noIncoterm")}</span>
            <ValidityText q={r as QuotationRow} className="text-[12px]" />
          </>
        ) : (
          <>
            <span className="mono">{(r as SalesOrderRow).pi_number ?? t("order.noPi")}</span>
            {(r as SalesOrderRow).latest_ship_date ? <DateText value={(r as SalesOrderRow).latest_ship_date} /> : null}
          </>
        )}
      </span>
    </>
  );
}

function PipelineSummary({ view, closed }: { view: ReturnType<typeof pipelineView>; closed: boolean }) {
  const t = useSalesT();
  const tx = useSalesTx();
  const pct = (r: number | null) => (r === null ? t("common.notEnoughData") : `${Math.round(r * 100)}%`);
  return (
    <div className="flex flex-col gap-2">
      <dl className="m-0 grid grid-cols-3 gap-px overflow-hidden rounded-card border border-hairline bg-hairline">
        {view.groups.map((g) => (
          <div key={g.kind} className="flex min-w-0 flex-col gap-1 bg-panel px-3 py-2.5 sm:px-4 sm:py-3">
            <dt className="truncate text-[12px] text-ink-4">{tx(`kinds.${g.kind}`)}</dt>
            <dd className="m-0 flex flex-wrap items-baseline gap-x-2">
              <span className="text-[18px] font-semibold tabular-nums leading-7 sm:text-[20px]">{g.count}</span>
              {g.value && g.value.amount !== "0" ? (
                <span className="text-[13px] text-ink-3">
                  <MoneyText amount={g.value.amount} currency={g.value.currency} compact size="sm" />
                </span>
              ) : (
                <span className="text-[12.5px] text-ink-4 max-sm:hidden">{g.kind === "requirement" ? t("pipeline.noAmounts") : null}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
      {closed && (
        <p className="m-0 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-ink-3">
          <span>
            {t("pipeline.enquiryToWon")}: <strong className="font-semibold text-ink">{pct(view.conversion.enquiryToWon)}</strong>
          </span>
          <span>
            {t("pipeline.quotationAccepted")}: <strong className="font-semibold text-ink">{pct(view.conversion.quotationAccepted)}</strong>
          </span>
        </p>
      )}
      {view.fxNote && <p className="m-0 text-[12.5px] text-warn-ink">{t("pipeline.fxNote", { base: view.base, currencies: [...new Set(view.columns.flatMap((c) => c.unconverted))].join(", ") })}</p>}
    </div>
  );
}
