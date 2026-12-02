"use client";

// RPT-01 Reports
/**
 * The front door to numbers: the team's default dashboard (switch to any other), every report grouped by
 * category (reports a workspace's packs don't have are left out; ones a role can't open are dimmed with why),
 * saved views across reports, and what's scheduled next. "Ask in words" (AI) turns a question into a report.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { registerPaletteAction } from "@/components/shell/palette-actions";
import { Button, ButtonLink } from "@/components/ui/button";
import { Pill, Skeleton } from "@/components/ui/primitives";
import { TextInput } from "@/components/ui/text-input";
import {
  IconArrowRight,
  IconCalendar,
  IconEyeOff,
  IconLock,
  IconPlus,
  IconSearch,
} from "@/components/ui/icons";
import { ErrorPanel } from "@/components/patterns";
import { formatDateTime, formatRelative } from "@/lib/format";
import {
  reportHref,
  type ReportCatalogueEntry,
  type ReportCategory,
  type ReportKey,
} from "@/lib/api/reports";
import {
  useDashboards,
  useReportCatalogue,
  useReportViews,
  useSchedules,
} from "@/lib/api/reports/hooks";
import {
  useReportLabels,
  useReportsT,
  useReportWorkspace,
  type ReportLabels,
} from "./context";
import { AskReportDialog, useAskAvailable } from "./ai";
import { DashboardBoard, BoardSkeleton } from "./dashboard";
import { useNewDashboard } from "./dashboards-screen";
import { codeTone } from "./context";
import { StatusText } from "@/components/patterns";

const CATEGORIES: ReportCategory[] = [
  "sales",
  "shipments",
  "money",
  "compliance",
];

export function ReportsSkeleton() {
  return (
    <>
      <div className="flex min-h-[52px] items-center justify-between gap-3 border-b border-line-soft px-4 py-2.5 md:px-6">
        <Skeleton className="h-5 w-28" />
        <Skeleton className="h-8 w-36" />
      </div>
      <PageBody>
        <BoardSkeleton />
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 wide:grid-cols-3">
          {Array.from({ length: 12 }, (_, i) => (
            <Skeleton key={i} className="h-[118px] w-full" rounded="card" />
          ))}
        </div>
      </PageBody>
    </>
  );
}

function ReportCard({
  entry,
  labels,
}: {
  entry: ReportCatalogueEntry;
  labels: ReportLabels;
}) {
  const { tl } = useReportsT();
  const locked = entry.unavailable_reason === "forbidden";
  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <h3 className="m-0 text-[14.5px] font-semibold text-ink">
          {labels.title(entry.key)}
        </h3>
        {locked ? (
          <IconLock size={15} className="mt-0.5 shrink-0 text-ink-4" />
        ) : (
          <IconArrowRight
            size={15}
            className="mt-0.5 shrink-0 text-ink-5 transition-transform group-hover:translate-x-0.5 group-hover:text-ink-3 rtl:-scale-x-100"
          />
        )}
      </div>
      <p className="m-0 line-clamp-2 text-[13px] leading-[19px] text-ink-3">
        {labels.description(entry.key)}
      </p>
      <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[12px] text-ink-4">
        {locked ? (
          <span>{tl("catalogue.unavailable.forbidden")}</span>
        ) : (
          <>
            <span>
              {tl("catalogue.savedViews", { count: entry.saved_view_count })}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {tl("catalogue.schedules", { count: entry.schedule_count })}
            </span>
            {entry.hidden_columns.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <IconEyeOff size={12} />
                {tl("catalogue.hiddenColumns", {
                  count: entry.hidden_columns.length,
                })}
              </span>
            )}
          </>
        )}
      </div>
    </>
  );
  const cls =
    "group flex h-full min-h-[118px] flex-col gap-1.5 rounded-card border bg-panel px-4 py-3.5";
  if (locked)
    return (
      <div
        className={cn(cls, "border-hairline opacity-70")}
        aria-disabled="true"
      >
        {inner}
      </div>
    );
  return (
    <Link
      href={reportHref(entry.key)}
      data-report-card={entry.key}
      className={cn(
        cls,
        "border-hairline shadow-raise transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-line hover:shadow-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
      )}
    >
      {inner}
    </Link>
  );
}

function ViewsForReport({
  entry,
  labels,
}: {
  entry: ReportCatalogueEntry;
  labels: ReportLabels;
}) {
  const { tl } = useReportsT();
  const views = useReportViews(entry.available ? entry.key : null);
  if (!views.data?.length) return null;
  return (
    <>
      {views.data.map((v) => (
        <li key={v.id}>
          <Link
            href={`${reportHref(entry.key)}?view=${encodeURIComponent(v.id)}`}
            className="flex min-h-11 items-center justify-between gap-3 rounded-control px-3 py-2 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-action"
          >
            <span className="min-w-0">
              <span className="block truncate text-[13.5px] font-medium text-ink">
                {v.name}
              </span>
              <span className="block truncate text-[12px] text-ink-4">
                {labels.title(entry.key)} ·{" "}
                {tl("views.updatedAgo", { when: formatRelative(v.updated_at) })}
              </span>
            </span>
            <Pill>
              {v.scope === "team"
                ? tl("views.teamShort")
                : tl("views.scope.user")}
            </Pill>
          </Link>
        </li>
      ))}
    </>
  );
}

function DashboardStrip() {
  const { tl } = useReportsT();
  const dashboards = useDashboards();
  const [picked, setPicked] = useState<string | null>(null);
  const list = dashboards.data ?? [];
  const current =
    list.find((d) => d.id === picked) ??
    list.find((d) => d.is_default) ??
    list[0] ??
    null;
  if (dashboards.isPending) return <BoardSkeleton />;
  if (dashboards.isError)
    return (
      <ErrorPanel
        error={dashboards.error}
        onRetry={() => dashboards.refetch()}
        compact
      />
    );
  if (!current) return null;
  return (
    <section
      aria-labelledby="reports-dashboard"
      className="flex flex-col gap-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2
            id="reports-dashboard"
            className="m-0 truncate text-[15px] font-semibold text-ink"
          >
            {current.name}
          </h2>
          {current.is_default && (
            <Pill tone="ok">{tl("dashboard.default")}</Pill>
          )}
        </div>
        <div className="flex items-center gap-2">
          {list.length > 1 && (
            <label className="inline-flex items-center gap-2 text-[12.5px] text-ink-4">
              <span className="max-md:sr-only">{tl("dashboard.switch")}</span>
              <select
                value={current.id}
                onChange={(e) => setPicked(e.target.value)}
                className="h-8 max-w-[200px] rounded-control border border-control bg-panel pe-7 ps-2.5 text-[12.5px] font-medium text-ink-2 touch:h-11"
              >
                {list.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <ButtonLink
            href={`/reports/dashboards/${current.id}`}
            size="sm"
            variant="ghost"
            iconEnd={<IconArrowRight size={13} className="rtl:-scale-x-100" />}
            className="touch:h-11"
          >
            {tl("dashboard.openFull")}
          </ButtonLink>
        </div>
      </div>
      <DashboardBoard dashboard={current} editing={false} />
    </section>
  );
}

function ScheduledSummary() {
  const { tl } = useReportsT();
  const s = useSchedules({});
  const catalogue = useReportCatalogue();
  const labels = useReportLabels(null, catalogue.data?.home_pack ?? null);
  const pending = s.items.filter((x) => x.status === "pending_approval").length;
  const next = [...s.items]
    .filter((x) => x.next_run_at)
    .sort((a, b) => a.next_run_at!.localeCompare(b.next_run_at!))
    .slice(0, 5);
  return (
    <section
      aria-labelledby="reports-scheduled"
      className="flex flex-col gap-2 rounded-card border border-hairline bg-panel p-4 shadow-raise"
    >
      <div className="flex items-center justify-between gap-2">
        <h2
          id="reports-scheduled"
          className="m-0 text-[14px] font-semibold text-ink"
        >
          {tl("catalogue.scheduled")}
        </h2>
        <ButtonLink href="/reports/schedules" size="sm" variant="link">
          {tl("catalogue.allSchedules")}
        </ButtonLink>
      </div>
      {pending > 0 && (
        <Link
          href="/reports/schedules?status=pending_approval"
          className="flex min-h-10 items-center justify-between gap-2 rounded-control border border-warn-line bg-warn-tint px-3 text-[13px] text-warn-ink hover:underline touch:min-h-11"
        >
          {tl("catalogue.waitingApproval", { count: pending })}
          <IconArrowRight size={13} className="rtl:-scale-x-100" />
        </Link>
      )}
      {s.query.isPending ? (
        <div className="flex flex-col gap-2 py-1">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ) : next.length === 0 ? (
        <p className="m-0 py-2 text-[13px] text-ink-3">
          {tl("catalogue.noSchedules")}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {next.map((x) => (
            <li
              key={x.id}
              className="flex min-h-11 items-center justify-between gap-3 border-b border-hairline py-2 last:border-0"
            >
              <span className="min-w-0">
                <span className="block truncate text-[13.5px] font-medium text-ink">
                  {x.name}
                </span>
                <span className="block truncate text-[12px] text-ink-4">
                  {x.target.kind === "report"
                    ? labels.title(x.target.report_key)
                    : tl("schedule.dashboard")}
                </span>
              </span>
              <span
                className="shrink-0 text-end text-[12px] tabular-nums text-ink-3"
                title={formatDateTime(x.next_run_at!, { zone: true })}
              >
                {formatRelative(x.next_run_at!)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {s.items.some((x) => x.status === "paused") && (
        <p className="m-0 pt-1 text-[12px] text-ink-4">
          <StatusText tone={codeTone("paused")}>
            {tl("catalogue.pausedCount", {
              count: s.items.filter((x) => x.status === "paused").length,
            })}
          </StatusText>
        </p>
      )}
    </section>
  );
}

export function ReportsScreen() {
  const { tl } = useReportsT();
  const catalogue = useReportCatalogue();
  const ws = useReportWorkspace();
  const router = useRouter();
  const labels = useReportLabels(
    null,
    catalogue.data?.home_pack ?? ws.homePack,
  );
  const askOn = useAskAvailable();
  const [asking, setAsking] = useState(false);
  const [q, setQ] = useState("");
  const nd = useNewDashboard();

  // Hide reports the workspace's packs don't have (a German importer never sees "Realisation pending").
  const visible = useMemo(
    () =>
      (catalogue.data?.items ?? []).filter(
        (e) => e.unavailable_reason !== "pack_not_enabled",
      ),
    [catalogue.data],
  );
  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return needle
      ? visible.filter((e) =>
          `${labels.title(e.key)} ${labels.description(e.key)}`
            .toLowerCase()
            .includes(needle),
        )
      : visible;
  }, [visible, q, labels]);
  const totalViews = visible.reduce(
    (a, e) => a + (e.available ? e.saved_view_count : 0),
    0,
  );

  // ⌘K: "Open report: Order book" for every report this person can open.
  useEffect(() => {
    const offs = visible
      .filter((e) => e.available)
      .map((e) =>
        registerPaletteAction({
          id: `report-${e.key}`,
          label: tl("catalogue.openReport", { name: labels.title(e.key) }),
          keywords: `${labels.title(e.key)} report`,
          icon: "reports",
          run: () => router.push(reportHref(e.key)),
        }),
      );
    return () => offs.forEach((off) => off());
  }, [visible, labels, router, tl]);

  return (
    <>
      <PageHeader
        title={tl("catalogue.title")}
        meta={tl("catalogue.subtitleShort")}
        actions={
          <>
            {askOn && (
              <Button variant="ai" onClick={() => setAsking(true)}>
                {tl("catalogue.ask")}
              </Button>
            )}
            <ButtonLink
              href="/reports/schedules"
              variant="secondary"
              icon={<IconCalendar size={14} />}
              className="max-md:hidden"
            >
              {tl("catalogue.schedulesLink")}
            </ButtonLink>
            <Button
              variant="primary"
              icon={<IconPlus size={14} />}
              onClick={nd.open}
              className="max-md:hidden"
            >
              {tl("dashboard.new")}
            </Button>
          </>
        }
      />
      <PageBody>
        <DashboardStrip />

        <section aria-labelledby="reports-all" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              id="reports-all"
              className="m-0 text-[15px] font-semibold text-ink"
            >
              {tl("catalogue.allReports")}
            </h2>
            <div className="w-full md:w-[280px]">
              <TextInput
                type="search"
                value={q}
                onChange={setQ}
                label={tl("catalogue.search")}
                labelHidden
                placeholder={tl("catalogue.search")}
                leading={<IconSearch size={14} />}
              />
            </div>
          </div>
          {catalogue.isPending ? (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 wide:grid-cols-3">
              {Array.from({ length: 12 }, (_, i) => (
                <Skeleton key={i} className="h-[118px] w-full" rounded="card" />
              ))}
            </div>
          ) : catalogue.isError ? (
            <ErrorPanel
              error={catalogue.error}
              onRetry={() => catalogue.refetch()}
            />
          ) : shown.length === 0 ? (
            <p className="m-0 rounded-card border border-dashed border-ink-6 px-4 py-8 text-center text-[13.5px] text-ink-3">
              {tl("catalogue.noMatch", { q })}
            </p>
          ) : (
            CATEGORIES.map((cat) => {
              const items = shown.filter((e) => e.category === cat);
              if (!items.length) return null;
              return (
                <div key={cat} className="flex flex-col gap-2">
                  <h3 className="eyebrow m-0 text-ink-4">
                    {tl(`catalogue.categories.${cat}`)}
                  </h3>
                  <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 md:grid-cols-2 wide:grid-cols-3 ultra:grid-cols-4">
                    {items.map((e) => (
                      <li key={e.key} className="min-w-0">
                        <ReportCard entry={e} labels={labels} />
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })
          )}
        </section>

        <div className="grid grid-cols-1 gap-4 wide:grid-cols-2">
          <section
            aria-labelledby="reports-views"
            className="flex flex-col gap-2 rounded-card border border-hairline bg-panel p-4 shadow-raise"
          >
            <h2
              id="reports-views"
              className="m-0 text-[14px] font-semibold text-ink"
            >
              {tl("views.title")}
            </h2>
            {totalViews === 0 && !catalogue.isPending ? (
              <p className="m-0 py-2 text-[13px] text-ink-3">
                {tl("catalogue.noViews")}
              </p>
            ) : (
              <ul className="-mx-3 my-0 flex list-none flex-col p-0">
                {visible.map((e) => (
                  <ViewsForReport key={e.key} entry={e} labels={labels} />
                ))}
              </ul>
            )}
          </section>
          <ScheduledSummary />
        </div>
      </PageBody>
      {askOn && (
        <AskReportDialog
          open={asking}
          onClose={() => setAsking(false)}
          titleOf={(k: ReportKey) => labels.title(k)}
        />
      )}
      {nd.dialog}
    </>
  );
}
