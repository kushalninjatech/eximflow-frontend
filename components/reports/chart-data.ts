/**
 * Chart data for a report result (dataviz: the data's job picks the form; categories largest-first or
 * chronological; ≤ 8 series in a stable entity order with the tail in "Other"). The figures people read stay
 * decimal strings in the table; numbers here are plot geometry only (`chartData` → `plotValue`).
 */
import {
  cellDecimal,
  chartData,
  compareExact,
  OTHER_KEY,
  ratio,
  type ChartData,
  type ChartPoint,
  type ReportCellValue,
  type ReportChartSpec,
  type ReportDefinition,
  type ReportResult,
} from "@/lib/api/reports";
import { AGEING_BUCKETS } from "@/lib/api/reports";
import type { ReportLabels } from "./context";
import { countryName, formatMonthKey } from "./context";

/** Dimensions read over time: plotted in order, never ranked. */
export function isChronological(
  dimension: string,
  result?: Pick<ReportResult, "group_by"> | null,
): boolean {
  const d = dimension === "dimension" ? (result?.group_by ?? "") : dimension;
  return d.endsWith("_month") || d === "month" || d === "quarter";
}

function cellKeyLabel(
  v: ReportCellValue | undefined,
  field: string,
  labels: ReportLabels,
): { key: string; label: string } | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v === "object" && "id" in v && "name" in v)
    return { key: v.id, label: v.name };
  if (
    typeof v === "string" ||
    typeof v === "number" ||
    typeof v === "boolean"
  ) {
    const s = String(v);
    if (
      field === "country" ||
      (/^[A-Z]{2}$/.test(s) && field.includes("country"))
    )
      return { key: s, label: countryName(s) };
    return { key: s, label: labels.code(field, s) };
  }
  return null;
}

/** Ageing buckets in base currency for plotting: each bucket's share of the row's base total (ratio of exact amounts). */
function ageingPoints(
  result: ReportResult,
  labels: ReportLabels,
): ChartPoint[] {
  const points: ChartPoint[] = [];
  for (const r of result.rows) {
    const buyer = cellKeyLabel(r.cells.buyer, "buyer", labels);
    const total = cellDecimal(r.cells.total ?? null);
    const base = cellDecimal(r.cells.total_base ?? null);
    if (!buyer || !total || !base || compareExact(total, "0") === 0) continue;
    for (const b of AGEING_BUCKETS) {
      const amt = cellDecimal(r.cells[b] ?? null);
      if (!amt || compareExact(amt, "0") === 0) continue;
      const share = ratio(amt, total, 8);
      if (!share) continue;
      points.push({
        category: buyer.key,
        categoryLabel: buyer.label,
        series: b,
        seriesLabel: labels.code("bucket", b),
        value: String(Number(share) * Number(base)),
      });
    }
  }
  return points;
}

export interface ReportChartData extends ChartData {
  /** Second measure for a comparison (sales: previous period), same categories. */
  compare?: (number | null)[] | null;
  /** Meter list: the whole each part is measured against. */
  totals?: (number | null)[] | null;
  chronological: boolean;
}

/**
 * Points for the chart: from the result's groups when it is grouped by the chart's dimension (totals over every
 * row), else from rows (cell of the dimension, or the row's group key), split by `series_by` when set.
 */
export function buildChartData(
  def: Pick<ReportDefinition, "key" | "columns" | "filters">,
  spec: ReportChartSpec,
  result: ReportResult,
  labels: ReportLabels,
  otherLabel: string,
): ReportChartData {
  const chronological = isChronological(spec.dimension, result);
  const top = chronological ? null : (spec.top ?? null);
  // Averages, maxima and rates don't add up into an "Other" bar.
  const measureCol = def.columns.find((c) => c.key === spec.measure);
  const fold =
    spec.measure === "count" ||
    measureCol?.aggregate === "sum" ||
    (!measureCol?.aggregate && measureCol?.type !== "percent");
  const currency =
    def.columns.find((c) => c.key === spec.measure)?.type === "money_base"
      ? result.base_currency
      : null;

  if (def.key === "ageing" && spec.series_by === "bucket") {
    const d = chartData(ageingPoints(result, labels), {
      top,
      seriesOrder: [...AGEING_BUCKETS],
      otherLabel,
      currency: result.base_currency,
    });
    return { ...d, chronological };
  }

  const groupLabel = new Map(
    result.groups.map((g) => [
      g.key,
      labels.groupKey(result.group_by, g.key, g.label),
    ]),
  );
  const points: ChartPoint[] = [];
  const useGroups =
    !spec.series_by &&
    result.groups.length > 0 &&
    result.group_by === spec.dimension;
  if (useGroups) {
    for (const g of result.groups) {
      const t =
        spec.measure === "count"
          ? { kind: "count" as const, value: g.count }
          : g.totals[spec.measure];
      let value: string | null = null;
      if (t?.kind === "count") value = String(t.value);
      else if (t?.kind === "number") value = t.value;
      else if (t && t.values.length === 1)
        value =
          "amount" in t.values[0] ? t.values[0].amount : t.values[0].value;
      if (value === null) continue;
      const label = groupLabel.get(g.key) ?? g.label;
      points.push({
        category: g.key || "__none",
        categoryLabel: chronological ? formatMonthKey(label) : label,
        series: spec.measure,
        seriesLabel: spec.measure,
        value,
      });
    }
  } else {
    for (const r of result.rows) {
      let cat: { key: string; label: string } | null = null;
      if (
        result.group_by === spec.dimension &&
        r.group_key !== undefined &&
        r.group_key !== null
      ) {
        cat = {
          key: r.group_key || "__none",
          label: groupLabel.get(r.group_key) ?? r.group_key,
        };
      } else {
        const field =
          spec.dimension === "dimension"
            ? (result.group_by ?? "dimension")
            : spec.dimension;
        cat = cellKeyLabel(r.cells[spec.dimension], field, labels);
        if (
          cat &&
          spec.dimension === "dimension" &&
          result.group_by === "category"
        )
          cat = { key: cat.key, label: labels.code("category", cat.key) };
      }
      if (!cat) continue;
      const value =
        spec.measure === "count"
          ? "1"
          : cellDecimal(r.cells[spec.measure] ?? null);
      if (value === null) continue;
      const ser = spec.series_by
        ? cellKeyLabel(r.cells[spec.series_by], spec.series_by, labels)
        : null;
      points.push({
        category: cat.key,
        categoryLabel: chronological ? formatMonthKey(cat.label) : cat.label,
        series: ser?.key ?? spec.measure,
        seriesLabel: ser?.label ?? spec.measure,
        value,
      });
    }
  }
  const declared = spec.series_by
    ? def.columns.find((c) => c.key === spec.series_by)?.options
    : undefined;
  const d = chartData(points, {
    top,
    chronological,
    seriesOrder: declared,
    otherLabel,
    currency,
    fold,
  });

  // Sales comparison (dumbbell) and meter wholes ride along on the same categories.
  let compare: (number | null)[] | null = null;
  let totals: (number | null)[] | null = null;
  if (def.key === "sales" && result.rows.some((r) => r.cells.previous_base)) {
    const prev = new Map(
      result.rows.map((r) => [
        cellKeyLabel(r.cells.dimension, result.group_by ?? "dimension", labels)
          ?.key ?? r.id,
        cellDecimal(r.cells.previous_base ?? null),
      ]),
    );
    // "Other" compares with the previous period of everything it folds in.
    const shown = new Set(d.categoryKeys);
    const rest = [...prev.entries()].filter(
      ([k, v]) => !shown.has(k) && v !== null,
    );
    const otherPrev = rest.length
      ? rest.reduce((sum, [, v]) => sum + Number(v), 0)
      : null;
    compare = d.categoryKeys.map((k) =>
      k === OTHER_KEY
        ? otherPrev
        : prev.has(k) && prev.get(k) !== null
          ? Number(prev.get(k))
          : null,
    );
  }
  if (spec.kind === "meter_list") {
    const byKey = new Map(
      result.rows.map((r) => [String(r.cells[spec.dimension] ?? r.id), r]),
    );
    totals = d.categoryKeys.map((k) => {
      const r = byKey.get(k);
      const v = r ? cellDecimal(r.cells.eo_required_base ?? null) : null;
      return v === null ? null : Number(v);
    });
  }
  return { ...d, compare, totals, chronological };
}

/** The filter a chart category narrows to (drill-down), or null when the dimension isn't filterable. */
export function drillFilter(
  def: Pick<ReportDefinition, "filters">,
  dimension: string,
  key: string,
): { key: string; value: string[] | { from: string; to: string } } | null {
  if (!key || key === OTHER_KEY || key === "__none") return null;
  if (dimension.endsWith("_month") && /^\d{4}-\d{2}$/.test(key)) {
    const base = dimension.replace(/_month$/, "");
    const f = def.filters.find(
      (x) =>
        x.type === "date_range" &&
        (x.key === base || x.key === `${base}_date` || x.key === `${base}_on`),
    );
    if (!f) return null;
    const [y, m] = key.split("-").map(Number);
    const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      key: f.key,
      value: {
        from: `${key}-01`,
        to: `${key}-${String(last).padStart(2, "0")}`,
      },
    };
  }
  const f = def.filters.find(
    (x) =>
      x.key === dimension &&
      x.type !== "date_range" &&
      x.type !== "boolean" &&
      x.type !== "text" &&
      x.type !== "number_range",
  );
  if (!f) return null;
  if (f.type === "enum" && f.options && !f.options.includes(key)) return null;
  return { key: f.key, value: [key] };
}
