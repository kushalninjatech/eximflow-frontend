"use client";

/**
 * Bar, line, area and donut charts (plan §3.6, per the dataviz rules): thin marks, 4 px rounded data-ends,
 * 2 px lines, recessive hairline grid, one axis, legend for ≥ 2 series, hover/focus tooltip, a table view
 * for every chart, dark mode stepped from the same ramps. Loaded lazily through ./index.
 */
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { getLocaleContext } from "@/lib/locale-context";
import { useUiT } from "../i18n";
import s from "./chart.module.css";

export interface Series {
  key: string;
  label: string;
  values: (number | null)[];
}

export interface ChartBaseProps {
  /** Accessible title, also the table caption. */
  title: string;
  categories: string[];
  series: Series[];
  height?: number;
  /** Value format for ticks, tooltip and table ("12,450 USD", "18.4 MT"). */
  format?: (v: number) => string;
  className?: string;
  /** Keep the previous render dimmed while refetching. */
  refetching?: boolean;
}

const color = (i: number) => `var(--series-${(i % 8) + 1})`;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    setW(el.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Clean ticks: 0 / 1,000 / 2,000 … covering [min, max]. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (max === min) max = min + 1;
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const norm = step0 / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const out: number[] = [];
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Number(v.toFixed(10)));
  return out;
}

function axisFormat(locale: string, max: number) {
  const nf = new Intl.NumberFormat(locale, max >= 10_000 ? { notation: "compact", maximumFractionDigits: 1 } : { maximumFractionDigits: 2 });
  return (v: number) => nf.format(v);
}

/* ---------------------------------------------------------------- frame */

function Legend({ series, kind }: { series: { key: string; label: string }[]; kind: "rect" | "line" }) {
  if (series.length < 2) return null;
  return (
    <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[12px] text-ink-3">
      {series.map((x, i) => (
        <li key={x.key} className="inline-flex items-center gap-1.5">
          {kind === "rect" ? <span aria-hidden="true" className="size-2.5 rounded-[3px]" style={{ background: color(i) }} /> : <span aria-hidden="true" className="h-0.5 w-3.5 rounded-full" style={{ background: color(i) }} />}
          {x.label}
        </li>
      ))}
    </ul>
  );
}

function DataTable({ title, categories, series, format }: { title: string; categories: string[]; series: Series[]; format: (v: number) => string }) {
  const t = useUiT();
  return (
    <div className="max-h-[320px] overflow-auto rounded-control border border-hairline">
      <table className="w-full border-collapse text-[12.5px]">
        <caption className="sr-only">{title}</caption>
        <thead className="sticky top-0 bg-subtle">
          <tr>
            <th scope="col" className="px-3 py-2 text-start font-medium text-ink-4">
              {t("chart.category")}
            </th>
            {series.map((x) => (
              <th key={x.key} scope="col" className="px-3 py-2 text-end font-medium text-ink-4">
                {x.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categories.map((c, ci) => (
            <tr key={c} className="border-t border-hairline">
              <th scope="row" className="px-3 py-1.5 text-start font-normal text-ink-2">
                {c}
              </th>
              {series.map((x) => (
                <td key={x.key} className="px-3 py-1.5 text-end tabular-nums text-ink">
                  {x.values[ci] === null || x.values[ci] === undefined ? "—" : format(x.values[ci] as number)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ChartFrame({ title, legend, table, children, className, refetching, actions }: { title: string; legend?: ReactNode; table: ReactNode; children: ReactNode; className?: string; refetching?: boolean; actions?: ReactNode }) {
  const t = useUiT();
  const [showTable, setShowTable] = useState(false);
  return (
    <figure className={cn(s.viz, "m-0 flex min-w-0 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">{legend}</div>
        <div className="ms-auto flex items-center gap-1">
          {actions}
          <button type="button" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)} className="h-7 rounded-md px-2 text-[12px] font-medium text-ink-4 hover:bg-subtle hover:text-ink max-md:h-10">
            {showTable ? t("chart.showChart") : t("chart.showTable")}
          </button>
        </div>
      </div>
      <figcaption className="sr-only">{title}</figcaption>
      {showTable ? table : <div className={cn(refetching && s.refetch)}>{children}</div>}
    </figure>
  );
}

function Tip({ x, y, width, title, rows }: { x: number; y: number; width: number; title: string; rows: { label: string; value: string; color: string; line?: boolean }[] }) {
  const left = Math.min(Math.max(x, 8), width - 8);
  const flip = x > width * 0.6;
  return (
    <div role="presentation" className="pointer-events-none absolute z-10 min-w-[140px] rounded-[10px] border border-line bg-panel px-3 py-2 text-[12px] shadow-lift" style={{ top: Math.max(0, y - 8), left, transform: `translate(${flip ? "calc(-100% - 12px)" : "12px"}, -100%)` }}>
      <div className="mb-1 font-medium text-ink-4">{title}</div>
      {rows.map((r) => (
        <div key={r.label} className="flex items-center gap-2 py-0.5">
          <span aria-hidden="true" className={cn("shrink-0 rounded-full", r.line ? "h-0.5 w-3" : "size-2")} style={{ background: r.color }} />
          <span className="font-semibold tabular-nums text-ink">{r.value}</span>
          <span className="truncate text-ink-4">{r.label}</span>
        </div>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Bar */

export function BarChart({ title, categories, series, height = 240, format, className, stacked, refetching }: ChartBaseProps & { stacked?: boolean }) {
  const locale = getLocaleContext().formatLocale;
  const fmt = useMemo(() => format ?? ((v: number) => new Intl.NumberFormat(locale).format(v)), [format, locale]);
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<{ ci: number; si: number | null } | null>(null);
  const totals = categories.map((_, ci) => series.reduce((a, x) => a + Math.max(0, x.values[ci] ?? 0), 0));
  const max = stacked ? Math.max(0, ...totals) : Math.max(0, ...series.flatMap((x) => x.values.map((v) => v ?? 0)));
  const min = stacked ? 0 : Math.min(0, ...series.flatMap((x) => x.values.map((v) => v ?? 0)));
  const ticks = niceTicks(min, max);
  const axisFmt = axisFormat(locale, Math.max(Math.abs(ticks[0]), ticks[ticks.length - 1]));
  const padL = 44;
  const padB = 26;
  const padT = 8;
  const plotW = Math.max(0, width - padL - 4);
  const plotH = height - padB - padT;
  const lo = ticks[0];
  const hi = ticks[ticks.length - 1];
  const y = (v: number) => padT + plotH - ((v - lo) / (hi - lo)) * plotH;
  const band = categories.length ? plotW / categories.length : 0;
  const groups = stacked ? 1 : series.length;
  const barW = Math.max(4, Math.min(24, (band * 0.7 - (groups - 1) * 2) / groups));
  const groupW = barW * groups + (groups - 1) * 2;
  const every = Math.max(1, Math.ceil((categories.length * 56) / Math.max(1, plotW)));

  const barPath = (x: number, y0: number, y1: number, w: number) => {
    const up = y1 < y0;
    const h = Math.abs(y0 - y1);
    const r = Math.min(4, h, w / 2);
    if (h < 0.5) return "";
    if (up) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
    return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
  };

  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    if (!categories.length) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const ci = hover ? (hover.ci + (e.key === "ArrowRight" ? 1 : -1) + categories.length) % categories.length : 0;
      setHover({ ci, si: null });
    } else if (e.key === "Escape") setHover(null);
  };

  return (
    <ChartFrame title={title} className={className} refetching={refetching} legend={<Legend series={series} kind="rect" />} table={<DataTable title={title} categories={categories} series={series} format={fmt} />}>
      <div ref={ref} className="relative w-full" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={title} tabIndex={0} onKeyDown={onKey} onBlur={() => setHover(null)} className={cn("block outline-none focus-visible:ring-2 focus-visible:ring-action/40 rounded-md", hover && s.dim)}>
            {ticks.map((tk) => (
              <g key={tk}>
                <line x1={padL} x2={width - 4} y1={y(tk)} y2={y(tk)} stroke={tk === 0 ? "var(--viz-axis)" : "var(--viz-grid)"} strokeWidth="1" />
                <text x={padL - 8} y={y(tk)} dy="0.32em" textAnchor="end" className="fill-ink-4 text-[11px] tabular-nums">
                  {axisFmt(tk)}
                </text>
              </g>
            ))}
            {categories.map((c, ci) => {
              const gx = padL + ci * band + (band - groupW) / 2;
              let acc = 0;
              return (
                <g key={c} onMouseEnter={() => setHover({ ci, si: null })} onMouseLeave={() => setHover(null)}>
                  <rect x={padL + ci * band} y={padT} width={band} height={plotH} fill="transparent" />
                  {series.map((x, si) => {
                    const v = x.values[ci];
                    if (v === null || v === undefined) return null;
                    let d: string;
                    if (stacked) {
                      const y0 = y(acc);
                      acc += Math.max(0, v);
                      const y1 = y(acc);
                      const isTop = series.slice(si + 1).every((n) => !((n.values[ci] ?? 0) > 0));
                      // 2 px surface gap between stacked segments: shave 1 px off each shared edge.
                      const bottom = si === 0 ? y0 : y0 - 1;
                      const topY = isTop ? y1 : y1 + 1;
                      d = isTop ? barPath(gx, bottom, topY, barW) : bottom - topY > 0.5 ? `M${gx},${bottom}V${topY}H${gx + barW}V${bottom}Z` : "";
                    } else {
                      d = barPath(gx + si * (barW + 2), y(0), y(v), barW);
                    }
                    return <path key={x.key} d={d} fill={color(si)} className={cn(s.mark, hover?.ci === ci && s.active)} onMouseEnter={() => setHover({ ci, si })} />;
                  })}
                  {ci % every === 0 && (
                    <text x={padL + ci * band + band / 2} y={height - 8} textAnchor="middle" className="fill-ink-4 text-[11px]">
                      {c}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        {hover && width > 0 && (
          <Tip
            x={padL + hover.ci * band + band / 2}
            y={y(stacked ? totals[hover.ci] : Math.max(0, ...series.map((x) => x.values[hover.ci] ?? 0)))}
            width={width}
            title={categories[hover.ci]}
            rows={series.map((x, i) => ({ label: x.label, value: x.values[hover.ci] === null ? "—" : fmt(x.values[hover.ci] as number), color: color(i) }))}
          />
        )}
      </div>
    </ChartFrame>
  );
}

/* ---------------------------------------------------------- Line / Area */

export function LineChart({ title, categories, series, height = 240, format, className, area, refetching }: ChartBaseProps & { area?: boolean }) {
  const locale = getLocaleContext().formatLocale;
  const fmt = useMemo(() => format ?? ((v: number) => new Intl.NumberFormat(locale).format(v)), [format, locale]);
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hi, setHi] = useState<number | null>(null);
  const gid = useId().replace(/:/g, "");
  const all = series.flatMap((x) => x.values.filter((v): v is number => v !== null));
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  const axisFmt = axisFormat(locale, ticks[ticks.length - 1]);
  const padL = 44;
  const padR = series.length <= 4 ? 8 : 8;
  const padB = 26;
  const padT = 10;
  const plotW = Math.max(0, width - padL - padR);
  const plotH = height - padB - padT;
  const lo = ticks[0];
  const top = ticks[ticks.length - 1];
  const x = (i: number) => padL + (categories.length > 1 ? (i * plotW) / (categories.length - 1) : plotW / 2);
  const y = (v: number) => padT + plotH - ((v - lo) / (top - lo)) * plotH;
  const every = Math.max(1, Math.ceil((categories.length * 56) / Math.max(1, plotW)));
  const path = (vals: (number | null)[]) => {
    let d = "";
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };
  const near = (clientX: number, rect: DOMRect) => {
    const px = clientX - rect.left;
    const i = Math.round(((px - padL) / Math.max(1, plotW)) * (categories.length - 1));
    return Math.max(0, Math.min(categories.length - 1, i));
  };
  return (
    <ChartFrame title={title} className={className} refetching={refetching} legend={<Legend series={series} kind={area ? "rect" : "line"} />} table={<DataTable title={title} categories={categories} series={series} format={fmt} />}>
      <div ref={ref} className="relative w-full" style={{ height }}>
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={title}
            tabIndex={0}
            onMouseMove={(e) => setHi(near(e.clientX, e.currentTarget.getBoundingClientRect()))}
            onMouseLeave={() => setHi(null)}
            onBlur={() => setHi(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                e.preventDefault();
                setHi((h) => (h === null ? 0 : Math.max(0, Math.min(categories.length - 1, h + (e.key === "ArrowRight" ? 1 : -1)))));
              } else if (e.key === "Escape") setHi(null);
            }}
            className="block rounded-md outline-none focus-visible:ring-2 focus-visible:ring-action/40"
          >
            <defs>
              {series.map((sr, i) => (
                <linearGradient key={sr.key} id={`${gid}-${i}`} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={color(i)} stopOpacity="0.16" />
                  <stop offset="1" stopColor={color(i)} stopOpacity="0.02" />
                </linearGradient>
              ))}
            </defs>
            {ticks.map((tk) => (
              <g key={tk}>
                <line x1={padL} x2={width - padR} y1={y(tk)} y2={y(tk)} stroke={tk === 0 ? "var(--viz-axis)" : "var(--viz-grid)"} strokeWidth="1" />
                <text x={padL - 8} y={y(tk)} dy="0.32em" textAnchor="end" className="fill-ink-4 text-[11px] tabular-nums">
                  {axisFmt(tk)}
                </text>
              </g>
            ))}
            {categories.map((c, i) =>
              i % every === 0 ? (
                <text key={c} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === categories.length - 1 ? "end" : "middle"} className="fill-ink-4 text-[11px]">
                  {c}
                </text>
              ) : null,
            )}
            {area &&
              series.map((sr, i) => {
                const d = path(sr.values);
                const lastI = sr.values.length - 1;
                return d ? <path key={sr.key} d={`${d}L${x(lastI)},${y(Math.max(lo, 0))}L${x(0)},${y(Math.max(lo, 0))}Z`} fill={`url(#${gid}-${i})`} /> : null;
              })}
            {series.map((sr, i) => (
              <path key={sr.key} d={path(sr.values)} fill="none" stroke={color(i)} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
            ))}
            {hi !== null && (
              <>
                <line x1={x(hi)} x2={x(hi)} y1={padT} y2={padT + plotH} stroke="var(--color-ink-5)" strokeWidth="1" />
                {series.map((sr, i) => (sr.values[hi] === null ? null : <circle key={sr.key} cx={x(hi)} cy={y(sr.values[hi] as number)} r="4" fill={color(i)} stroke="var(--color-panel)" strokeWidth="2" />))}
              </>
            )}
            {/* end labels: ≤ 4 series are direct-labelled at the line end */}
            {series.length <= 4 &&
              series.map((sr, i) => {
                const li = sr.values.length - 1;
                const v = sr.values[li];
                return v === null || v === undefined ? null : <circle key={sr.key} cx={x(li)} cy={y(v)} r="3.5" fill={color(i)} stroke="var(--color-panel)" strokeWidth="2" />;
              })}
          </svg>
        )}
        {hi !== null && width > 0 && <Tip x={x(hi)} y={y(Math.max(...series.map((sr) => sr.values[hi] ?? lo)))} width={width} title={categories[hi]} rows={series.map((sr, i) => ({ label: sr.label, value: sr.values[hi] === null ? "—" : fmt(sr.values[hi] as number), color: color(i), line: true }))} />}
      </div>
    </ChartFrame>
  );
}

export function AreaChart(props: ChartBaseProps) {
  return <LineChart {...props} area />;
}

/* ---------------------------------------------------------------- Donut */

export interface DonutProps {
  title: string;
  items: { key: string; label: string; value: number }[];
  format?: (v: number) => string;
  /** Center label (total by default). */
  center?: ReactNode;
  size?: number;
  className?: string;
}

/** Part-of-whole for ≤ 6 parts (fold the rest into "Other"); 2 px surface gaps between segments. */
export function DonutChart({ title, items, format, center, size = 180, className }: DonutProps) {
  const t = useUiT();
  const locale = getLocaleContext().formatLocale;
  const fmt = format ?? ((v: number) => new Intl.NumberFormat(locale).format(v));
  const [hover, setHover] = useState<number | null>(null);
  const total = items.reduce((a, b) => a + b.value, 0);
  const r = size / 2;
  const inner = r * 0.68;
  const starts = items.reduce<number[]>((acc, it, i) => [...acc, (acc[i] ?? -Math.PI / 2) + (total ? it.value / total : 0) * Math.PI * 2], [-Math.PI / 2]);
  const arcs = items.map((it, i) => {
    const frac = total ? it.value / total : 0;
    const a0 = starts[i];
    const a1 = starts[i + 1];
    const gap = items.length > 1 ? 1 / r : 0; // ≈ 2 px surface gap
    const s0 = a0 + gap;
    const s1 = Math.max(s0, a1 - gap);
    const large = s1 - s0 > Math.PI ? 1 : 0;
    const p = (rad: number, a: number) => `${r + rad * Math.cos(a)},${r + rad * Math.sin(a)}`;
    const d = `M${p(r, s0)}A${r},${r} 0 ${large} 1 ${p(r, s1)}L${p(inner, s1)}A${inner},${inner} 0 ${large} 0 ${p(inner, s0)}Z`;
    return { d, i, frac };
  });
  const tableSeries: Series[] = [{ key: "v", label: t("chart.value"), values: items.map((x) => x.value) }];
  return (
    <ChartFrame title={title} className={className} table={<DataTable title={title} categories={items.map((x) => x.label)} series={tableSeries} format={fmt} />}>
      <div className="flex flex-wrap items-center gap-6">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg width={size} height={size} role="img" aria-label={`${title}: ${items.map((x) => `${x.label} ${fmt(x.value)}`).join(", ")}`} className={cn(hover !== null && s.dim)}>
            {arcs.map((a) => (
              <path key={items[a.i].key} d={a.d} fill={color(a.i)} className={cn(s.mark, hover === a.i && s.active)} onMouseEnter={() => setHover(a.i)} onMouseLeave={() => setHover(null)} />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
            {hover !== null ? (
              <>
                <span className="text-[18px] font-semibold tabular-nums text-ink">{fmt(items[hover].value)}</span>
                <span className="max-w-[60%] truncate text-[11.5px] text-ink-4">{items[hover].label}</span>
              </>
            ) : (
              (center ?? (
                <>
                  <span className="text-[18px] font-semibold tabular-nums text-ink">{fmt(total)}</span>
                  <span className="text-[11.5px] text-ink-4">{t("chart.total")}</span>
                </>
              ))
            )}
          </div>
        </div>
        <ul className="m-0 flex min-w-[160px] flex-1 list-none flex-col gap-1.5 p-0 text-[12.5px]">
          {items.map((it, i) => (
            <li key={it.key} className="flex items-center gap-2" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <span aria-hidden="true" className="size-2.5 shrink-0 rounded-[3px]" style={{ background: color(i) }} />
              <span className="min-w-0 flex-1 truncate text-ink-3">{it.label}</span>
              <span className="tabular-nums font-medium text-ink">{fmt(it.value)}</span>
              <span className="w-10 text-end tabular-nums text-ink-4">{total ? Math.round((it.value / total) * 100) : 0}%</span>
            </li>
          ))}
        </ul>
      </div>
    </ChartFrame>
  );
}
