"use client";

// BNK-01 Bank submissions (register): bills under LC, D/P, D/A and direct — the bank's reference, submitted,
// accepted, maturity and overdue, with what is outstanding per currency.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { useT } from "@/lib/i18n";
import { usePaletteAction } from "@/components/shell/palette-actions";
import { Board, type BoardColumn } from "@/components/views";
import { RefChip, Tooltip } from "@/components/ui";
import { IconAlert, IconDownload } from "@/components/ui/icons";
import { DataTable, DateText, ListPage, MoneyText, NotStated, StatusText, useListState, type FilterField, type GroupDef, type QuickFilter, type TableColumn } from "@/components/patterns";
import { BANK_ROUTES, BANK_STATUSES, BUCKETS, registerSummary, submissionRow, useBankSubmissions, type Bucket, type SubmissionRow } from "@/lib/api/bank-submissions";
import { DayCount, useAnyPermission, useToday } from "@/components/customs/shared";
import { downloadCsv } from "@/components/customs/csv";
import { BILL_TONE } from "@/components/lc/labels";
import { NewBillDialog } from "./new-bill-dialog";

export function BankRegister() {
  const t = useT("lc");
  const router = useRouter();
  const params = useSearchParams();
  const today = useToday();
  const canWrite = useAnyPermission("trade:write", "finance:write");
  const legacyId = params.get("id");
  useEffect(() => {
    if (legacyId) router.replace(`/bank-submissions/${legacyId}`);
  }, [legacyId, router]);
  const creating = params.get("new") === "1";
  usePaletteAction(canWrite ? { id: "bank-new-bill", label: t("bank.register.new"), keywords: "bill lodge bank collection d/p d/a", icon: "plus", run: () => router.push("/bank-submissions?new=1") } : null);

  const fields = useMemo<FilterField<SubmissionRow>[]>(
    () => [
      { id: "bucket", label: t("bank.register.columns.bucket"), type: "enum", options: BUCKETS.map((b) => ({ value: b, label: t(`bank.register.buckets.${b}`) })), value: (r) => r.bucket },
      { id: "route", label: t("bank.register.columns.route"), type: "enum", options: BANK_ROUTES.map((r) => ({ value: r, label: t(`bank.route.${r}`) })), value: (r) => r.route },
      { id: "status", label: t("bank.register.columns.status"), type: "enum", options: BANK_STATUSES.map((s) => ({ value: s, label: t(`bank.status.${s}`) })), value: (r) => r.status },
      { id: "bank", label: t("bank.register.columns.bank"), type: "text", value: (r) => r.bank },
      { id: "lc", label: t("bank.register.columns.lc"), type: "text", value: (r) => r.lcNumber },
      { id: "shipment", label: t("bank.register.columns.shipments"), type: "text", value: (r) => r.shipments.join(" ") },
      { id: "submitted", label: t("bank.register.columns.submitted"), type: "date", value: (r) => r.submittedOn, group: t("register.groups.dates") },
      { id: "maturity", label: t("bank.register.columns.maturity"), type: "date", value: (r) => r.maturity?.on ?? null, group: t("register.groups.dates") },
    ],
    [t],
  );
  const quick = useMemo<QuickFilter[]>(() => BUCKETS.map((b) => ({ id: b, label: t(`bank.register.buckets.${b}`), clauses: [{ field: "bucket", op: "in", values: [b] }] })), [t]);
  const groups = useMemo<GroupDef<SubmissionRow>[]>(
    () => [
      { id: "bucket", label: t("bank.register.columns.bucket"), value: (r) => r.bucket, labelOf: (k) => t(`bank.register.buckets.${k as Bucket}`), order: [...BUCKETS] },
      { id: "route", label: t("bank.register.columns.route"), value: (r) => r.route, labelOf: (k) => t(`bank.route.${k as "lc"}`) },
      { id: "bank", label: t("bank.register.columns.bank"), value: (r) => r.bank ?? "" },
    ],
    [t],
  );
  const list = useListState<SubmissionRow>({ page: "bank-submissions", fields, quickFilters: quick, defaults: { sort: [{ id: "submitted", desc: true }] } });
  const bills = useBankSubmissions({ limit: 200 });
  const all = useMemo(() => bills.items.map((b) => submissionRow(b, today)), [bills.items, today]);
  const rows = useMemo(() => list.apply(all, { search: (r) => [r.ref, r.bankReference, r.bank, r.drawee, r.lcNumber, ...r.shipments].filter(Boolean).join(" ") }), [list, all]);
  const summary = useMemo(() => registerSummary(all), [all]);

  const columns = useMemo<TableColumn<SubmissionRow>[]>(
    () => [
      {
        id: "ref",
        header: t("bank.register.columns.ref"),
        kind: "ref",
        value: (r) => r.ref,
        cell: (r) => (
          <span className="flex items-center gap-1.5">
            <RefChip value={r.ref} href={`/bank-submissions/${r.id}`} size="sm" />
            {r.attention.length > 0 && (
              <Tooltip content={r.attention.map((a) => t(`bank.attention.${a}`)).join(" · ")}>
                <span role="img" className={r.attention.includes("overdue") || r.attention.includes("discrepancies") ? "text-block-ink" : "text-warn-ink"} aria-label={r.attention.map((a) => t(`bank.attention.${a}`)).join(", ")}>
                  <IconAlert size={13} />
                </span>
              </Tooltip>
            )}
          </span>
        ),
        card: "title",
        hideable: false,
      },
      { id: "route", header: t("bank.register.columns.route"), width: 120, value: (r) => r.route, cell: (r) => <span className="text-ink-2">{t(`bank.route.${r.route}`)}</span>, card: "subtitle" },
      {
        id: "status",
        header: t("bank.register.columns.status"),
        kind: "status",
        width: 170,
        value: (r) => r.status,
        cell: (r) => (r.bucket === "overdue" ? <StatusText tone="block">{t("bank.register.buckets.overdue")}</StatusText> : <StatusText tone={BILL_TONE[r.status]}>{t(`bank.status.${r.status}`)}</StatusText>),
        card: "badge",
      },
      { id: "amount", header: t("bank.register.columns.amount"), kind: "money", money: (r) => r.amount, sum: true, card: "meta" },
      { id: "bank", header: t("bank.register.columns.bank"), width: 210, value: (r) => r.bank, cell: (r) => (r.bank ? <span className="truncate">{r.bank}</span> : <NotStated />), card: "hidden" },
      { id: "drawee", header: t("bank.register.columns.drawee"), width: 200, value: (r) => r.drawee, cell: (r) => (r.drawee ? <span className="truncate">{r.drawee}</span> : <NotStated />), card: "hidden" },
      { id: "lc", header: t("bank.register.columns.lc"), width: 170, value: (r) => r.lcNumber, cell: (r) => (r.lcNumber ? <span className="mono text-[12.5px] text-ink-2">{r.lcNumber}</span> : <span className="text-ink-5">—</span>), card: "hidden" },
      { id: "shipments", header: t("bank.register.columns.shipments"), width: 150, value: (r) => r.shipments.join(", "), cell: (r) => <span className="mono text-[12.5px] text-ink-2">{r.shipments.join(", ")}</span>, card: "meta" },
      { id: "submitted", header: t("bank.register.columns.submitted"), kind: "date", value: (r) => r.submittedOn, cell: (r) => <DateText value={r.submittedOn} />, card: "hidden" },
      { id: "bankRef", header: t("bank.register.columns.bankRef"), width: 150, value: (r) => r.bankReference, cell: (r) => (r.bankReference ? <span className="mono text-[12.5px]">{r.bankReference}</span> : <NotStated />), card: "hidden" },
      {
        id: "maturity",
        header: t("bank.register.columns.maturity"),
        kind: "date",
        width: 150,
        value: (r) => r.maturity?.on ?? null,
        cell: (r) =>
          r.maturity ? (
            <span className="flex flex-col leading-tight">
              <DateText value={r.maturity.on} />
              <DayCount days={r.maturity.days} tone={r.maturity.tone} />
            </span>
          ) : (
            <NotStated />
          ),
        card: "hidden",
      },
    ],
    [t],
  );

  const board = useMemo<BoardColumn<SubmissionRow>[]>(() => BUCKETS.map((b) => ({ key: b, label: t(`bank.register.buckets.${b}`), items: rows.filter((r) => r.bucket === b), meta: String(rows.filter((r) => r.bucket === b).length) })), [rows, t]);

  const exportCsv = () =>
    downloadCsv(
      `bank-submissions-${today}.csv`,
      [t("bank.register.columns.ref"), t("bank.register.columns.route"), t("bank.register.columns.status"), t("bank.register.columns.bank"), t("bank.register.columns.drawee"), t("bank.register.columns.lc"), t("bank.register.columns.shipments"), t("register.columns.currency"), t("bank.register.columns.amount"), t("bank.register.columns.submitted"), t("bank.register.columns.bankRef"), t("bank.register.columns.maturity")],
      rows.map((r) => [r.ref, t(`bank.route.${r.route}`), t(`bank.status.${r.status}`), r.bank, r.drawee, r.lcNumber, r.shipments.join(" "), r.amount.currency, r.amount.amount, r.submittedOn, r.bankReference, r.maturity?.on]),
    );

  return (
    <>
      <ListPage
        list={list}
        screen="BNK-01"
        title={t("bank.register.title")}
        noun={t("bank.register.nounPlural")}
        count={rows.length}
        meta={
          all.length ? (
            <span className="flex flex-wrap gap-x-3 gap-y-1">
              {summary.outstanding.map((m) => (
                <span key={`o-${m.currency}`} className="inline-flex items-center gap-1.5">
                  <span className="text-ink-4">{t("bank.register.outstanding")}</span>
                  <MoneyText value={m} className="text-[12.5px]" />
                </span>
              ))}
              {summary.overdue.map((m) => (
                <span key={`d-${m.currency}`} className="inline-flex items-center gap-1.5 text-block-ink">
                  <span>{t("bank.register.overdueTotal")}</span>
                  <MoneyText value={m} className="text-[12.5px]" />
                </span>
              ))}
            </span>
          ) : null
        }
        views={["list", "board"]}
        archivable={false}
        primaryAction={canWrite ? { label: t("bank.register.new"), href: "/bank-submissions?new=1", shortcut: "C" } : null}
        moreActions={[{ id: "csv", label: t("register.exportCsv"), icon: <IconDownload size={14} />, onSelect: exportCsv }]}
        groupOptions={groups.map((g) => ({ id: g.id, label: g.label }))}
        sortOptions={[
          { id: "submitted", label: t("bank.register.columns.submitted") },
          { id: "maturity", label: t("bank.register.columns.maturity") },
        ]}
        searchPlaceholder={t("bank.register.search")}
        loading={bills.query.isLoading}
        error={bills.query.error}
        onRetry={() => void bills.query.refetch()}
        isEmpty={rows.length === 0}
        empty={{ title: list.isFiltered && all.length ? t("bank.register.emptyFiltered") : t("bank.register.empty.title"), body: list.isFiltered && all.length ? undefined : t("bank.register.empty.body") }}
      >
        {(view) =>
          view === "board" ? (
            <Board
              label={t("bank.register.title")}
              columns={board}
              getId={(r) => r.id}
              getLabel={(r) => `${r.ref} · ${r.drawee ?? r.bank ?? ""}`}
              href={(r) => `/bank-submissions/${r.id}`}
              lockedReason={t("bank.register.boardLocked")}
              renderCard={(r) => (
                <>
                  <span className="flex items-center justify-between gap-2">
                    <span className="mono text-[12px] font-medium text-ink-2">{r.ref}</span>
                    <span className="text-[11.5px] text-ink-4">{t(`bank.route.${r.route}`)}</span>
                  </span>
                  <span className="truncate text-[13px] font-medium leading-tight">{r.drawee ?? r.bank}</span>
                  <span className="flex items-center justify-between gap-2 text-[12px]">
                    <MoneyText value={r.amount} className="text-[12px]" />
                    {r.maturity && <DayCount days={r.maturity.days} tone={r.maturity.tone} />}
                  </span>
                  {r.openDiscrepancies > 0 && <span className="text-[11.5px] font-medium text-block-ink">{t("bank.discrepancy.openCount", { count: r.openDiscrepancies })}</span>}
                </>
              )}
            />
          ) : (
            <DataTable
              label={t("bank.register.title")}
              list={list}
              rows={rows}
              columns={columns}
              getRowId={(r) => r.id}
              groups={groups}
              sorting="client"
              rowHref={(r) => `/bank-submissions/${r.id}`}
              renderCard={(r) => (
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex items-center justify-between gap-3">
                    <span className="mono min-w-0 truncate text-[14px] font-medium text-ink">{r.ref}</span>
                    <MoneyText value={r.amount} className="shrink-0 text-[13px]" />
                  </span>
                  <span className="truncate text-[13px] text-ink-2">
                    {t(`bank.route.${r.route}`)} · {r.drawee ?? r.bank}
                  </span>
                  <span className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12.5px] text-ink-3">
                    {r.bucket === "overdue" ? <StatusText tone="block">{t("bank.register.buckets.overdue")}</StatusText> : <StatusText tone={BILL_TONE[r.status]}>{t(`bank.status.${r.status}`)}</StatusText>}
                    {r.shipments.length > 0 && <span className="mono">{r.shipments.join(", ")}</span>}
                    {r.maturity && <DayCount days={r.maturity.days} tone={r.maturity.tone} />}
                  </span>
                </span>
              )}
              rowActions={(r) => [{ id: "open", label: t("bank.register.open"), href: `/bank-submissions/${r.id}` }]}
              hasMore={bills.hasMore}
              loadingMore={bills.isLoadingMore}
              onLoadMore={() => void bills.loadMore()}
              persistKey="bank-submissions"
            />
          )
        }
      </ListPage>
      {canWrite && creating && <NewBillDialog open lcId={params.get("lc")} shipmentId={params.get("shipment")} onClose={() => router.replace("/bank-submissions")} onCreated={(b) => router.push(`/bank-submissions/${b.id}`)} />}
    </>
  );
}

