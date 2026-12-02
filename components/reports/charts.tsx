"use client";

/**
 * Report chart forms beyond F0's vertical bar and line charts (dataviz method): ranked horizontal bars (one hue,
 * or stacked with a 2 px surface gap), a dumbbell for "this period vs the one before" (one hue, two steps — never
 * a second axis), diverging bars with a grey midpoint, a meter list (fulfilled against the whole, the track a
 * lighter step of the same hue) and a segmented bar. Every form has a legend for ≥ 2 series, a hover and focus
 * tooltip, arrow-key navigation, and a table view. Text stays in text tokens; colour sits on marks only.
 */
import { useId, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useReportsT } from "./context";
import type { ReportChartData } from "./chart-data";
import s from "./charts.module.css";

export type Palette = "categorical" | "sequential";

export function seriesColor(
  i: number,
  palette: Palette = "categorical",
): string {
  return palette === "sequential"
    ? `var(--seq-${Math.min(5, i + 1)})`
    : `var(--series-${(i % 8) + 1})`;
}

/* ------------------------------------------------------------------ frame */

export function Legend({
  items,
  palette = "categorical",
  kind = "rect",
}: {
  items: { key: string; label: string; color?: string }[];
  palette?: Palette;
  kind?: "rect" | "dot" | "line";
}) {
  if (items.length < 2) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-ink-3">
      {items.map((x, i) => (
        <li key={x.key} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden="true"
            className={cn(
              kind === "dot"
                ? "size-2.5 rounded-full"
                : kind === "line"
                  ? "h-0.5 w-3.5 rounded-full"
                  : "size-2.5 rounded-[3px]",
            )}
            style={{ background: x.color ?? seriesColor(i, palette) }}
          />
          {x.label}
        </li>
      ))}
    </ul>
  );
}

export function ChartTable({
  title,
  data,
  format,
  compareLabel,
  currentLabel,
}: {
  title: string;
  data: ReportChartData;
  format: (v: number) => string;
  compareLabel?: string;
  currentLabel?: string;
}) {
  const { tl } = useReportsT();
  const cols = data.compare
    ? [
        { key: "__prev", label: compareLabel ?? "", values: data.compare },
        ...data.series.map((x) => ({ ...x, label: currentLabel ?? x.label })),
      ]
    : data.series;
  return (
    <div className="max-h-[340px] overflow-auto rounded-control border border-hairline">
      <table className="w-full border-collapse text-[12.5px]">
        <caption className="sr-only">{title}</caption>
        <thead className="sticky top-0 bg-subtle">
          <tr>
            <th
              scope="col"
              className="px-3 py-2 text-start font-medium text-ink-4"
            >
              {tl("chart.category")}
            </th>
            {cols.map((x) => (
              <th
                key={x.key}
                scope="col"
                className="px-3 py-2 text-end font-medium text-ink-4"
              >
                {cols.length === 1 && !data.compare
                  ? tl("chart.value")
                  : x.label}
              </th>
            ))}
            {data.totals && (
              <th
                scope="col"
                className="px-3 py-2 text-end font-medium text-ink-4"
              >
                {tl("chart.of")}
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {data.categories.map((c, ci) => (
            <tr key={`${c}-${ci}`} className="border-t border-hairline">
              <th
                scope="row"
                className="px-3 py-1.5 text-start font-normal text-ink-2"
              >
                {c}
              </th>
              {cols.map((x) => (
                <td
                  key={x.key}
                  className="px-3 py-1.5 text-end tabular-nums text-ink"
                >
                  {x.values[ci] === null || x.values[ci] === undefined
                    ? "—"
                    : format(x.values[ci] as number)}
                </td>
              ))}
              {data.totals && (
                <td className="px-3 py-1.5 text-end tabular-nums text-ink">
                  {data.totals[ci] === null
                    ? "—"
                    : format(data.totals[ci] as number)}
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Legend row + "Show table" toggle around a chart body; the table view is the accessible equivalent. */
export function ChartFrame({
  title,
  legend,
  table,
  children,
  refetching,
  className,
}: {
  title: string;
  legend?: ReactNode;
  table: ReactNode;
  children: ReactNode;
  refetching?: boolean;
  className?: string;
}) {
  const { tl } = useReportsT();
  const [showTable, setShowTable] = useState(false);
  return (
    <figure className={cn(s.viz, "m-0 flex min-w-0 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">{legend}</div>
        <button
          type="button"
          aria-pressed={showTable}
          onClick={() => setShowTable((v) => !v)}
          className="ms-auto h-7 rounded-md px-2 text-[12px] font-medium text-ink-4 hover:bg-subtle hover:text-ink max-md:h-10"
        >
          {showTable ? tl("chart.showChart") : tl("chart.showTable")}
        </button>
      </div>
      <figcaption className="sr-only">{title}</figcaption>
      {showTable ? (
        table
      ) : (
        <div className={cn(refetching && s.refetch)}>{children}</div>
      )}
    </figure>
  );
}

/* ------------------------------------------------------------------ row-based forms */

function useRowNav(count: number) {
  const [active, setActive] = useState<number | null>(null);
  const onKeyDown = (e: KeyboardEvent<HTMLElement>, i: number) => {
    if (
      e.key !== "ArrowDown" &&
      e.key !== "ArrowUp" &&
      e.key !== "Home" &&
      e.key !== "End"
    )
      return;
    e.preventDefault();
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? count - 1
          : Math.max(
              0,
              Math.min(count - 1, i + (e.key === "ArrowDown" ? 1 : -1)),
            );
    const list = (
      e.currentTarget.closest("[data-chart-rows]") as HTMLElement | null
    )?.querySelectorAll<HTMLElement>("[data-chart-row]");
    list?.[next]?.focus();
    setActive(next);
  };
  return { active, setActive, onKeyDown };
}

function Tip({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; value: string; color?: string }[];
}) {
  return (
    <div
      role="presentation"
      className="pointer-events-none absolute end-0 top-full z-20 mt-1 min-w-[160px] rounded-[10px] border border-line bg-panel px-3 py-2 text-[12px] shadow-lift"
    >
      <div className="mb-1 font-medium text-ink-4">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 py-0.5">
          {r.color && (
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full"
              style={{ background: r.color }}
            />
          )}
          <span className="font-semibold tabular-nums text-ink">{r.value}</span>
          <span className="truncate text-ink-4">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

interface RowChartProps {
  title: string;
  data: ReportChartData;
  format: (v: number) => string;
  /** Click or Enter on a category (drill-down); null keys aren't drillable. */
  onSelect?: (categoryKey: string) => void;
  canSelect?: (categoryKey: string) => boolean;
  palette?: Palette;
  refetching?: boolean;
}

function RowShell({
  label,
  value,
  i,
  nav,
  title,
  tip,
  onSelect,
  selectable,
  children,
}: {
  label: string;
  value: string;
  i: number;
  nav: ReturnType<typeof useRowNav>;
  title: string;
  tip: ReactNode;
  onSelect?: () => void;
  selectable: boolean;
  children: ReactNode;
}) {
  const on = nav.active === i;
  return (
    <div
      data-chart-row=""
      role="listitem"
      tabIndex={i === 0 || on ? 0 : -1}
      aria-label={`${label}: ${value}`}
      title={selectable ? title : undefined}
      onMouseEnter={() => nav.setActive(i)}
      onMouseLeave={() => nav.setActive(null)}
      onFocus={() => nav.setActive(i)}
      onBlur={() => nav.setActive(null)}
      onKeyDown={(e) => {
        nav.onKeyDown(e, i);
        if ((e.key === "Enter" || e.key === " ") && selectable && onSelect) {
          e.preventDefault();
          onSelect();
        }
      }}
      onClick={selectable ? onSelect : undefined}
      className={cn(
        s.row,
        on && s.rowActive,
        "relative grid grid-cols-[minmax(84px,min(32%,240px))_1fr_auto] items-center gap-3 rounded-md px-1.5 py-[5px] outline-none focus-visible:ring-2 focus-visible:ring-action/40 max-md:py-2",
        selectable && "cursor-pointer",
      )}
    >
      <span className="truncate text-[12.5px] text-ink-2">{label}</span>
      <span className="relative flex h-4 min-w-0 items-center">{children}</span>
      <span className="min-w-[64px] text-end text-[12px] font-medium tabular-nums text-ink">
        {value}
      </span>
      {on && tip}
    </div>
  );
}

/** Ranked horizontal bars: one hue for one series; stacked (2 px gap, data end rounded) for a split. */
export function RankedBars({
  title,
  data,
  format,
  onSelect,
  canSelect,
  palette = "categorical",
  refetching,
}: RowChartProps) {
  const { tl } = useReportsT();
  const nav = useRowNav(data.categories.length);
  const totals = data.categories.map((_, ci) =>
    data.series.reduce((a, x) => a + Math.max(0, x.values[ci] ?? 0), 0),
  );
  const max = Math.max(0, ...totals) || 1;
  const id = useId();
  return (
    <ChartFrame
      title={title}
      refetching={refetching}
      legend={
        <Legend
          palette={palette}
          items={data.series.map((x) => ({ key: x.key, label: x.label }))}
        />
      }
      table={<ChartTable title={title} data={data} format={format} />}
    >
      <div
        role="list"
        aria-label={title}
        data-chart-rows=""
        id={id}
        className={cn("flex flex-col", nav.active !== null && s.dim)}
      >
        {data.categories.map((c, ci) => {
          const key = data.categoryKeys[ci];
          const selectable = !!onSelect && (canSelect?.(key) ?? true);
          return (
            <RowShell
              key={`${key}-${ci}`}
              i={ci}
              nav={nav}
              label={c}
              value={format(totals[ci])}
              title={tl("chart.filterTo", { name: c })}
              selectable={selectable}
              onSelect={() => onSelect?.(key)}
              tip={
                data.series.length > 1 ? (
                  <Tip
                    title={c}
                    rows={data.series.map((x, si) => ({
                      label: x.label,
                      value:
                        x.values[ci] === null
                          ? "—"
                          : format(x.values[ci] as number),
                      color: seriesColor(si, palette),
                    }))}
                  />
                ) : null
              }
            >
              <span
                className="flex h-full items-center gap-[2px]"
                style={{ width: `${(totals[ci] / max) * 100}%` }}
              >
                {data.series.map((x, si) => {
                  const v = Math.max(0, x.values[ci] ?? 0);
                  if (!v) return null;
                  const last = data.series
                    .slice(si + 1)
                    .every((n) => !((n.values[ci] ?? 0) > 0));
                  return (
                    <span
                      key={x.key}
                      className={cn(
                        s.mark,
                        nav.active === ci && s.active,
                        "h-3 min-w-[2px]",
                        last && "rounded-e-[4px]",
                      )}
                      style={{
                        flexGrow: v,
                        flexBasis: 0,
                        background: seriesColor(si, palette),
                      }}
                    />
                  );
                })}
              </span>
            </RowShell>
          );
        })}
      </div>
    </ChartFrame>
  );
}

/** This period against the one before, per category: two dots of one hue joined by a line (no second axis). */
export function Dumbbell({
  title,
  data,
  format,
  onSelect,
  canSelect,
  currentLabel,
  previousLabel,
  refetching,
}: RowChartProps & { currentLabel: string; previousLabel: string }) {
  const { tl } = useReportsT();
  const nav = useRowNav(data.categories.length);
  const cur = data.series[0]?.values ?? [];
  const prev = data.compare ?? [];
  const max = Math.max(
    1,
    ...cur.map((v) => v ?? 0),
    ...prev.map((v) => v ?? 0),
  );
  const pct = (v: number) => `${(Math.max(0, v) / max) * 100}%`;
  return (
    <ChartFrame
      title={title}
      refetching={refetching}
      legend={
        <Legend
          kind="dot"
          items={[
            { key: "prev", label: previousLabel, color: "var(--prev)" },
            { key: "cur", label: currentLabel, color: "var(--series-1)" },
          ]}
        />
      }
      table={
        <ChartTable
          title={title}
          data={data}
          format={format}
          compareLabel={previousLabel}
          currentLabel={currentLabel}
        />
      }
    >
      <div
        role="list"
        aria-label={title}
        data-chart-rows=""
        className={cn("flex flex-col", nav.active !== null && s.dim)}
      >
        {data.categories.map((c, ci) => {
          const a = prev[ci];
          const b = cur[ci];
          const key = data.categoryKeys[ci];
          const selectable = !!onSelect && (canSelect?.(key) ?? true);
          return (
            <RowShell
              key={`${key}-${ci}`}
              i={ci}
              nav={nav}
              label={c}
              value={b === null || b === undefined ? "—" : format(b)}
              title={tl("chart.filterTo", { name: c })}
              selectable={selectable}
              onSelect={() => onSelect?.(key)}
              tip={
                <Tip
                  title={c}
                  rows={[
                    {
                      label: previousLabel,
                      value: a === null || a === undefined ? "—" : format(a),
                      color: "var(--prev)",
                    },
                    {
                      label: currentLabel,
                      value: b === null || b === undefined ? "—" : format(b),
                      color: "var(--series-1)",
                    },
                  ]}
                />
              }
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-1/2 h-px bg-[var(--viz-grid)]"
              />
              {a !== null &&
                a !== undefined &&
                b !== null &&
                b !== undefined && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-[var(--prev)]"
                    style={{
                      insetInlineStart: pct(Math.min(a, b)),
                      width: `calc(${pct(Math.max(a, b))} - ${pct(Math.min(a, b))})`,
                    }}
                  />
                )}
              {a !== null && a !== undefined && (
                <span
                  aria-hidden="true"
                  className={cn(
                    s.mark,
                    "absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--prev)] ring-2 ring-[var(--color-panel)] rtl:translate-x-1/2",
                  )}
                  style={{ insetInlineStart: pct(a) }}
                />
              )}
              {b !== null && b !== undefined && (
                <span
                  aria-hidden="true"
                  className={cn(
                    s.mark,
                    nav.active === ci && s.active,
                    "absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[var(--series-1)] ring-2 ring-[var(--color-panel)] rtl:translate-x-1/2",
                  )}
                  style={{ insetInlineStart: pct(b) }}
                />
              )}
            </RowShell>
          );
        })}
      </div>
    </ChartFrame>
  );
}

/** Two poles around a neutral midpoint: above plan one hue, below the other; the midline is grey. */
export function DivergingBars({
  title,
  data,
  format,
  onSelect,
  canSelect,
  positiveLabel,
  negativeLabel,
  refetching,
}: RowChartProps & { positiveLabel: string; negativeLabel: string }) {
  const { tl } = useReportsT();
  const nav = useRowNav(data.categories.length);
  const values = data.series[0]?.values ?? [];
  const max = Math.max(1, ...values.map((v) => Math.abs(v ?? 0)));
  return (
    <ChartFrame
      title={title}
      refetching={refetching}
      legend={
        <Legend
          items={[
            { key: "neg", label: negativeLabel, color: "var(--neg)" },
            { key: "pos", label: positiveLabel, color: "var(--pos)" },
          ]}
        />
      }
      table={<ChartTable title={title} data={data} format={format} />}
    >
      <div
        role="list"
        aria-label={title}
        data-chart-rows=""
        className={cn("flex flex-col", nav.active !== null && s.dim)}
      >
        {data.categories.map((c, ci) => {
          const v = values[ci] ?? 0;
          const w = `${(Math.abs(v) / max) * 50}%`;
          const key = data.categoryKeys[ci];
          const selectable = !!onSelect && (canSelect?.(key) ?? true);
          return (
            <RowShell
              key={`${key}-${ci}`}
              i={ci}
              nav={nav}
              label={c}
              value={format(v)}
              title={tl("chart.open", { name: c })}
              selectable={selectable}
              onSelect={() => onSelect?.(key)}
              tip={null}
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-[-4px] start-1/2 w-px bg-[var(--mid)]"
              />
              {v !== 0 && (
                <span
                  aria-hidden="true"
                  className={cn(
                    s.mark,
                    nav.active === ci && s.active,
                    "absolute h-3",
                    v > 0
                      ? "start-1/2 rounded-e-[4px] bg-[var(--pos)]"
                      : "end-1/2 rounded-s-[4px] bg-[var(--neg)]",
                  )}
                  style={{ width: w }}
                />
              )}
            </RowShell>
          );
        })}
      </div>
    </ChartFrame>
  );
}

/** One meter per item: fulfilled share of the whole; the track is a lighter step of the same hue. */
export function MeterList({
  title,
  data,
  format,
  formatTotal,
  onSelect,
  canSelect,
  refetching,
}: RowChartProps & { formatTotal: (v: number) => string }) {
  const { tl } = useReportsT();
  const nav = useRowNav(data.categories.length);
  const values = data.series[0]?.values ?? [];
  return (
    <ChartFrame
      title={title}
      refetching={refetching}
      table={<ChartTable title={title} data={data} format={format} />}
    >
      <div
        role="list"
        aria-label={title}
        data-chart-rows=""
        className={cn("flex flex-col gap-1", nav.active !== null && s.dim)}
      >
        {data.categories.map((c, ci) => {
          const v = Math.max(0, Math.min(1, values[ci] ?? 0));
          const whole = data.totals?.[ci];
          const key = data.categoryKeys[ci];
          const selectable = !!onSelect && (canSelect?.(key) ?? true);
          return (
            <RowShell
              key={`${key}-${ci}`}
              i={ci}
              nav={nav}
              label={c}
              value={format(values[ci] ?? 0)}
              title={tl("chart.open", { name: c })}
              selectable={selectable}
              onSelect={() => onSelect?.(key)}
              tip={
                whole !== null && whole !== undefined ? (
                  <Tip
                    title={c}
                    rows={[
                      { label: tl("chart.of"), value: formatTotal(whole) },
                    ]}
                  />
                ) : null
              }
            >
              <span
                aria-hidden="true"
                className="flex h-2 w-full overflow-hidden rounded-full bg-[var(--track)]"
              >
                <span
                  className={cn(
                    s.mark,
                    nav.active === ci && s.active,
                    "h-full rounded-full bg-[var(--series-1)]",
                  )}
                  style={{ width: `${v * 100}%` }}
                />
              </span>
            </RowShell>
          );
        })}
      </div>
    </ChartFrame>
  );
}

/** One whole split into ≤ 6 parts (tall segmented bar): shares printed inside when they fit, legend names parts. */
export function SegmentedBar({
  title,
  data,
  format,
  refetching,
}: RowChartProps) {
  const items = data.categories
    .map((c, ci) => ({
      key: data.categoryKeys[ci],
      label: c,
      value: Math.max(
        0,
        data.series.reduce((a, x) => a + (x.values[ci] ?? 0), 0),
      ),
    }))
    .filter((x) => x.value > 0)
    .slice(0, 6);
  const total = items.reduce((a, x) => a + x.value, 0) || 1;
  return (
    <ChartFrame
      title={title}
      refetching={refetching}
      legend={
        <Legend items={items.map((x) => ({ key: x.key, label: x.label }))} />
      }
      table={<ChartTable title={title} data={data} format={format} />}
    >
      <div
        role="img"
        aria-label={`${title}: ${items.map((x) => `${x.label} ${format(x.value)}`).join(", ")}`}
        className="flex h-7 w-full gap-[2px]"
      >
        {items.map((x, i) => {
          const share = x.value / total;
          return (
            <span
              key={x.key}
              title={`${x.label}: ${format(x.value)}`}
              className={cn(
                s.mark,
                "flex items-center overflow-hidden rounded-[4px] px-2 text-[11.5px] font-semibold text-on-status",
              )}
              style={{
                flexGrow: x.value,
                flexBasis: 0,
                background: seriesColor(i),
              }}
            >
              {share >= 0.12 ? `${Math.round(share * 100)}%` : ""}
            </span>
          );
        })}
      </div>
    </ChartFrame>
  );
}
