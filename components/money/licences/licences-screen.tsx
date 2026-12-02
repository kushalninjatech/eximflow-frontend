"use client";

// LIC-01 Licences — duty-free import licences (pack schemes, e.g. Advance Authorisation, EPCG) with their export obligation.
import { useMemo } from "react";
import { DataTable, DateText, ListPage, useListState, type FilterField, type QuickFilter, type TableColumn } from "@/components/patterns";
import { licenceProgress, useLicences, type Licence, type LicenceScheme, type LicenceStatus } from "@/lib/api/incentives";
import { cn } from "@/lib/cn";
import { IncentiveTabs, Meter, StatusPill, useProceedsT, useWorkspaceDay, useFittedColumns } from "../shared";

const STATUSES: LicenceStatus[] = ["active", "eo_fulfilled", "eodc_applied", "closed", "expired"];
export const licenceTone = (s: LicenceStatus) => (s === "eo_fulfilled" || s === "closed" ? "ok" : s === "expired" ? "block" : s === "eodc_applied" ? "info" : "neutral");

export function LicencesScreen() {
  const t = useProceedsT();
  const { today } = useWorkspaceDay();
  const q = useLicences();
  const fields = useMemo<FilterField<Licence>[]>(
    () => [
      { id: "status", label: t("licence.statusLabel"), type: "enum", options: STATUSES.map((s) => ({ value: s, label: t(`licence.status.${s}`) })), value: (r) => r.status },
      { id: "scheme", label: t("licence.scheme"), type: "enum", options: (["advance_authorisation", "epcg", "other"] as LicenceScheme[]).map((s) => ({ value: s, label: t(`licence.schemes.${s}`) })), value: (r) => r.scheme },
      { id: "eo_due_on", label: t("licence.eoDue"), type: "date", value: (r) => r.eo_due_on },
    ],
    [t],
  );
  const quick = useMemo<QuickFilter[]>(
    () => [
      { id: "active", label: t("licence.status.active"), clauses: [{ field: "status", op: "in", values: ["active"] }] },
      { id: "eo_soon", label: t("licence.quick.eoSoon"), clauses: [{ field: "eo_due_on", op: "next_days", values: ["90"] }] },
    ],
    [t],
  );
  const list = useListState<Licence>({ page: "licences", fields, quickFilters: quick, defaults: { sort: [{ id: "eo_due_on", desc: false }] } });
  const rows = useMemo(() => list.apply(q.data?.items ?? [], { search: (r) => [r.number, r.scheme_label].join(" ") }), [list, q.data]);

  const columns = useMemo<TableColumn<Licence>[]>(
    () => [
      { id: "number", header: t("licence.number"), kind: "ref", width: 170, hideable: false, value: (r) => r.number, cell: (r) => <span className="mono text-[12.5px] font-medium">{r.number}</span>, card: "title" },
      { id: "scheme", width: 170, header: t("licence.scheme"), value: (r) => r.scheme_label, card: "subtitle" },
      { id: "issued_on", hidden: true, header: t("licence.issued"), kind: "date", value: (r) => r.issued_on, cell: (r) => <DateText value={r.issued_on} />, card: "hidden" },
      { id: "import_valid_until", header: t("licence.importValidity"), kind: "date", value: (r) => r.import_valid_until, cell: (r) => <DateText value={r.import_valid_until} />, card: "hidden" },
      {
        id: "eo_due_on",
        header: t("licence.eoDue"),
        kind: "date",
        value: (r) => r.eo_due_on,
        cell: (r) => {
          const p = licenceProgress(r, today);
          return (
            <span className="flex flex-col leading-tight">
              <DateText value={r.eo_due_on} />
              {r.status === "active" && <span className={cn("text-[11.5px] font-medium", p.tone === "block" ? "text-block-ink" : p.tone === "warn" ? "text-warn-ink" : "text-ink-4")}>{p.daysToEo < 0 ? t("licence.overdueBy", { count: -p.daysToEo }) : t("licence.daysLeft", { count: p.daysToEo })}</span>}
            </span>
          );
        },
        card: "subtitle",
      },
      {
        id: "import_used",
        header: t("licence.importUsed"),
        width: 150,
        value: (r) => Number(licenceProgress(r, today).importUsedPct),
        cell: (r) => {
          const pct = Number(licenceProgress(r, today).importUsedPct);
          return (
            <span className="flex w-28 flex-col gap-1">
              <span className="text-[12.5px] tabular-nums">{pct}%</span>
              <Meter pct={pct} label={t("licence.importUsed")} tone="info" />
            </span>
          );
        },
        card: "hidden",
      },
      {
        id: "eo_fulfilled",
        header: t("licence.eoFulfilled"),
        width: 150,
        value: (r) => Number(licenceProgress(r, today).eoFulfilledPct),
        cell: (r) => {
          const p = licenceProgress(r, today);
          const pct = Number(p.eoFulfilledPct);
          return (
            <span className="flex w-28 flex-col gap-1">
              <span className="text-[12.5px] tabular-nums">{pct}%</span>
              <Meter pct={pct} label={t("licence.eoFulfilled")} tone={p.tone === "ok" ? "ok" : p.tone === "block" ? "block" : p.tone === "warn" ? "warn" : "info"} />
            </span>
          );
        },
        card: "meta",
      },
      { id: "status", header: t("licence.statusLabel"), kind: "status", value: (r) => r.status, cell: (r) => <StatusPill tone={licenceTone(r.status)}>{t(`licence.status.${r.status}`)}</StatusPill>, card: "badge" },
    ],
    [t, today],
  );
  const fitted = useFittedColumns(columns, ["import_valid_until", "scheme", "status"]);

  return (
    <ListPage
      list={list}
      screen="LIC-01"
      title={t("licence.title")}
      noun={t("licence.noun")}
      meta={<IncentiveTabs />}
      count={rows.length}
      archivable={false}
      sortOptions={[{ id: "eo_due_on", label: t("licence.eoDue") }]}
      loading={q.isLoading}
      error={q.error}
      onRetry={() => q.refetch()}
      isEmpty={rows.length === 0}
      empty={{ title: t("licence.emptyTitle"), body: t("licence.emptyBody") }}
    >
      <DataTable label={t("licence.title")} list={list} rows={rows} columns={fitted} getRowId={(r) => r.id} sorting="client" rowHref={(r) => `/licences/${r.id}`} persistKey="money-licences" />
    </ListPage>
  );
}
