"use client";

/**
 * ReportFilterBar: one row above the chart and table (dataviz rule) with typed filters from the report's
 * definition (fiscal-aware date presets, multi-choice lists, flags, text), search, group-by, column picker and
 * Table / Chart / Both. On phones it collapses to "Filters (n)" opening a full-screen sheet.
 */
import { useId, useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/choice";
import { DateRange } from "@/components/ui/date-input";
import {
  Drawer,
  DropdownMenu,
  Popover,
  type MenuEntry,
} from "@/components/ui/overlay";
import { Segmented } from "@/components/ui/primitives";
import { Select } from "@/components/ui/combobox";
import { TextInput } from "@/components/ui/text-input";
import { Flag } from "@/components/ui/display";
import {
  IconChevronDown,
  IconClose,
  IconColumns,
  IconFilter,
  IconGroup,
  IconSearch,
} from "@/components/ui/icons";
import {
  DATE_PRESETS,
  datePreset,
  isFilterSet,
  type DatePreset,
  type FilterValue,
  type ReportColumn,
  type ReportDefinition,
  type ReportRow,
  type ReportViewState,
} from "@/lib/api/reports";
import {
  countryName,
  formatDay,
  useReportsT,
  type ReportLabels,
} from "./context";

export interface FacetOption {
  value: string;
  label: string;
  leading?: ReactNode;
}

/** Choices for a filter from the report's own rows (ids match what the report filters on). */
export function facetOptions(
  def: Pick<ReportDefinition, "key" | "columns" | "filters">,
  filterKey: string,
  rows: readonly ReportRow[],
  labels: ReportLabels,
): FacetOption[] {
  const f = def.filters.find((x) => x.key === filterKey);
  if (!f) return [];
  if (f.type === "enum")
    return (f.options ?? []).map((o) => ({
      value: o,
      label: labels.code(f.key, o),
    }));
  const seen = new Map<string, FacetOption>();
  const add = (value: string, label: string, leading?: ReactNode) => {
    if (value && !seen.has(value)) seen.set(value, { value, label, leading });
  };
  const col = def.columns.find((c) => c.key === filterKey);
  for (const r of rows) {
    if (f.type === "party" || f.type === "person") {
      const v =
        r.cells[filterKey] ??
        r.cells[def.columns.find((c) => c.type === f.type)?.key ?? ""];
      if (v && typeof v === "object" && "id" in v && "name" in v)
        add(
          v.id,
          v.name,
          f.type === "party" && "country" in v && v.country ? (
            <Flag country={String(v.country)} size={14} />
          ) : undefined,
        );
    } else if (f.type === "country") {
      const direct = col?.type === "country" ? r.cells[filterKey] : null;
      const party =
        r.cells[def.columns.find((c) => c.type === "party")?.key ?? ""];
      const code =
        typeof direct === "string"
          ? direct
          : party && typeof party === "object" && "country" in party
            ? String(party.country)
            : "";
      if (code) add(code, countryName(code), <Flag country={code} size={14} />);
    } else if (f.type === "currency") {
      for (const v of Object.values(r.cells))
        if (
          v &&
          typeof v === "object" &&
          "currency" in v &&
          "amount" in v &&
          v.currency
        )
          add(String(v.currency), String(v.currency));
      if (typeof r.cells.currency === "string")
        add(r.cells.currency, r.cells.currency);
    } else if (f.type === "port" || f.type === "text") {
      const v = r.cells[filterKey];
      if (typeof v === "string" && v) add(v, v);
    }
  }
  return [...seen.values()].sort((a, b) => a.label.localeCompare(b.label));
}

function rangeOf(v: FilterValue | undefined): {
  from: string | null;
  to: string | null;
} {
  return v && typeof v === "object" && !Array.isArray(v)
    ? { from: v.from ?? null, to: v.to ?? null }
    : { from: null, to: null };
}

function listOf(v: FilterValue | undefined): string[] {
  if (Array.isArray(v)) return v;
  if (typeof v === "string" && v) return [v];
  return [];
}

/** Which preset a range is, if any (so the chip reads "This financial year", not two dates). */
function presetOf(
  range: { from: string | null; to: string | null },
  now: number,
  timeZone: string,
  fiscal: number,
): DatePreset | null {
  if (!range.from || !range.to) return null;
  return (
    DATE_PRESETS.find((p) => {
      const r = datePreset(p, now, timeZone, fiscal);
      return r.from === range.from && r.to === range.to;
    }) ?? null
  );
}

export interface FilterContext {
  now: number;
  timeZone: string;
  fiscalStartMonth: number;
}

/** "Status: In transit, Pre-shipment" / "ETD: This quarter" — what a set filter reads as. */
export function useFilterSummary(
  def: ReportDefinition,
  labels: ReportLabels,
  options: (key: string) => FacetOption[],
  ctx: FilterContext,
) {
  const { tl } = useReportsT();
  return (key: string, v: FilterValue | undefined): string | null => {
    const f = def.filters.find((x) => x.key === key);
    if (!f || !isFilterSet(v)) return null;
    if (f.type === "boolean") return labels.filter(f);
    if (f.type === "date_range" || f.type === "number_range") {
      const r = rangeOf(v);
      const p = presetOf(r, ctx.now, ctx.timeZone, ctx.fiscalStartMonth);
      const text = p
        ? tl(`presets.${p}`)
        : r.from && r.to
          ? `${formatDay(r.from)} – ${formatDay(r.to)}`
          : r.from
            ? tl("filters.ui.from", { date: formatDay(r.from) })
            : tl("filters.ui.until", { date: formatDay(r.to!) });
      return `${labels.filter(f)}: ${text}`;
    }
    const opts = options(key);
    const vals = listOf(v).map(
      (x) => opts.find((o) => o.value === x)?.label ?? labels.code(key, x),
    );
    const shown =
      vals.length > 2
        ? `${vals.slice(0, 2).join(", ")} +${vals.length - 2}`
        : vals.join(", ");
    return `${labels.filter(f)}: ${shown}`;
  };
}

/* ------------------------------------------------------------------ one filter's editor */

function ChoiceList({
  options,
  value,
  onChange,
  label,
}: {
  options: FacetOption[];
  value: string[];
  onChange: (v: string[]) => void;
  label: string;
}) {
  const { tl } = useReportsT();
  const [q, setQ] = useState("");
  const shown = q
    ? options.filter(
        (o) =>
          o.label.toLowerCase().includes(q.toLowerCase()) ||
          o.value.toLowerCase().includes(q.toLowerCase()),
      )
    : options;
  return (
    <div className="flex w-full flex-col gap-2 md:w-[260px]">
      {options.length > 8 && (
        <TextInput
          value={q}
          onChange={setQ}
          placeholder={tl("filters.ui.find")}
          label={tl("filters.ui.find")}
          labelHidden
          leading={<IconSearch size={14} />}
        />
      )}
      <div
        role="group"
        aria-label={label}
        className="flex max-h-[280px] flex-col gap-0.5 overflow-auto max-md:max-h-none"
      >
        {shown.length === 0 && (
          <p className="m-0 px-1 py-2 text-[12.5px] text-ink-4">
            {tl("filters.ui.noChoices")}
          </p>
        )}
        {shown.map((o) => (
          <label
            key={o.value}
            className="flex min-h-8 cursor-pointer items-center gap-2 rounded-md px-1.5 hover:bg-subtle touch:min-h-11"
          >
            <Checkbox
              checked={value.includes(o.value)}
              onChange={(on) =>
                onChange(
                  on ? [...value, o.value] : value.filter((x) => x !== o.value),
                )
              }
              ariaLabel={o.label}
            />
            {o.leading}
            <span className="truncate text-[13px] text-ink-2">{o.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}

function DateFilter({
  value,
  onChange,
  ctx,
  label,
  presets,
}: {
  value: FilterValue | undefined;
  onChange: (v: FilterValue | undefined) => void;
  ctx: FilterContext;
  label: string;
  presets: DatePreset[];
}) {
  const { tl } = useReportsT();
  const r = rangeOf(value);
  const active = presetOf(r, ctx.now, ctx.timeZone, ctx.fiscalStartMonth);
  return (
    <div className="flex w-full flex-col gap-3 md:w-[300px]">
      <div role="group" aria-label={label} className="grid grid-cols-2 gap-1">
        {presets.map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={active === p}
            onClick={() =>
              onChange(
                datePreset(p, ctx.now, ctx.timeZone, ctx.fiscalStartMonth),
              )
            }
            className={cn(
              "flex min-h-8 items-center rounded-md px-2 text-start text-[12.5px] touch:min-h-11",
              active === p
                ? "bg-ink font-medium text-on-ink"
                : "text-ink-2 hover:bg-subtle",
            )}
          >
            {tl(`presets.${p}`)}
          </button>
        ))}
      </div>
      <div className="border-t border-hairline pt-3">
        <DateRange
          label={tl("presets.custom")}
          value={r}
          onChange={(v) => onChange(v.from || v.to ? v : undefined)}
        />
      </div>
    </div>
  );
}

const DUE_PRESETS: DatePreset[] = [
  "next_30",
  "this_month",
  "this_quarter",
  "last_30",
  "this_fy",
  "last_fy",
];
const PAST_PRESETS: DatePreset[] = [
  "last_30",
  "last_90",
  "this_month",
  "last_month",
  "this_quarter",
  "last_quarter",
  "this_fy",
  "last_fy",
  "ytd",
  "today",
];

/** Due dates look ahead; everything else looks back. */
function presetsFor(key: string): DatePreset[] {
  return ["due", "expiry", "eo_deadline", "promised"].includes(key)
    ? DUE_PRESETS
    : PAST_PRESETS;
}

export function FilterEditor({
  def,
  filterKey,
  value,
  onChange,
  options,
  ctx,
  labels,
}: {
  def: ReportDefinition;
  filterKey: string;
  value: FilterValue | undefined;
  onChange: (v: FilterValue | undefined) => void;
  options: FacetOption[];
  ctx: FilterContext;
  labels: ReportLabels;
}) {
  const { tl } = useReportsT();
  const f = def.filters.find((x) => x.key === filterKey)!;
  const listId = useId();
  if (f.type === "date_range" || f.type === "number_range")
    return (
      <DateFilter
        value={value}
        onChange={onChange}
        ctx={ctx}
        label={labels.filter(f)}
        presets={presetsFor(f.key)}
      />
    );
  if (f.type === "boolean")
    return (
      <Checkbox
        checked={value === true}
        onChange={(on) => onChange(on ? true : undefined)}
        label={labels.filter(f)}
      />
    );
  if (f.type === "text") {
    return (
      <div className="w-full md:w-[260px]">
        <TextInput
          label={labels.filter(f)}
          value={typeof value === "string" ? value : ""}
          onChange={(v) => onChange(v.trim() ? v : undefined)}
          list={options.length ? listId : undefined}
          placeholder={
            f.match === "prefix"
              ? tl("filters.ui.startsWith")
              : tl("filters.ui.contains")
          }
          inputMode={f.match === "prefix" ? "numeric" : undefined}
        />
        {options.length > 0 && (
          <datalist id={listId}>
            {options.map((o) => (
              <option key={o.value} value={o.value} />
            ))}
          </datalist>
        )}
      </div>
    );
  }
  if (!f.multiple) {
    return (
      <div className="w-full md:w-[240px]">
        <Select
          label={labels.filter(f)}
          value={typeof value === "string" ? value : ""}
          onChange={(v) => onChange(v || undefined)}
          options={[
            { value: "", label: tl("filters.ui.any") },
            ...options.map((o) => ({ value: o.value, label: o.label })),
          ]}
        />
      </div>
    );
  }
  return (
    <ChoiceList
      label={labels.filter(f)}
      options={options}
      value={listOf(value)}
      onChange={(v) => onChange(v.length ? v : undefined)}
    />
  );
}

/* ------------------------------------------------------------------ the bar */

export interface ReportFilterBarProps {
  /** False when the chart's figure is hidden for this role: no Table / Chart switch. */
  chartable?: boolean;
  def: ReportDefinition;
  state: ReportViewState;
  onChange: (patch: Partial<ReportViewState>) => void;
  labels: ReportLabels;
  ctx: FilterContext;
  options: (key: string) => FacetOption[];
  /** Columns this person can see (for the picker). */
  columns: ReportColumn[];
  search: string;
  onSearch: (q: string) => void;
  searchRef?: React.Ref<HTMLInputElement>;
  extra?: ReactNode;
  /** Phone: the sheet is open. */
  sheetOpen: boolean;
  onSheetOpen: (open: boolean) => void;
  groupRef?: React.Ref<HTMLSelectElement>;
}

function FilterChip({
  def,
  filterKey,
  state,
  onChange,
  labels,
  ctx,
  options,
  summary,
}: {
  def: ReportDefinition;
  filterKey: string;
  state: ReportViewState;
  onChange: ReportFilterBarProps["onChange"];
  labels: ReportLabels;
  ctx: FilterContext;
  options: FacetOption[];
  summary: string | null;
}) {
  const { tl } = useReportsT();
  const f = def.filters.find((x) => x.key === filterKey)!;
  const set = isFilterSet(state.filters[filterKey]);
  const update = (v: FilterValue | undefined) => {
    const next = { ...state.filters };
    if (v === undefined) delete next[filterKey];
    else next[filterKey] = v;
    onChange({ filters: next });
  };
  if (f.type === "boolean") {
    return (
      <button
        type="button"
        aria-pressed={set}
        onClick={() => update(set ? undefined : true)}
        className={cn(
          "hit-y press inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium",
          set
            ? "border-ink bg-ink text-on-ink"
            : "border-control bg-panel text-ink-2 hover:bg-subtle",
        )}
      >
        {labels.filter(f)}
      </button>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center rounded-full border text-[12.5px] font-medium",
        set
          ? "border-action/40 bg-action/[0.06] text-ink"
          : "border-dashed border-ink-6 bg-panel text-ink-3",
      )}
    >
      <Popover
        label={labels.filter(f)}
        trigger={
          <button
            type="button"
            className={cn(
              "hit-y inline-flex h-full max-w-[280px] items-center gap-1.5 rounded-full ps-3 hover:text-ink",
              set ? "pe-1.5" : "pe-2.5",
            )}
          >
            <span className="truncate">{summary ?? labels.filter(f)}</span>
            {!set && (
              <IconChevronDown size={12} className="shrink-0 text-ink-4" />
            )}
          </button>
        }
      >
        <FilterEditor
          def={def}
          filterKey={filterKey}
          value={state.filters[filterKey]}
          onChange={update}
          options={options}
          ctx={ctx}
          labels={labels}
        />
      </Popover>
      {set && (
        <button
          type="button"
          onClick={() => update(undefined)}
          aria-label={tl("filters.ui.clearOne", { name: labels.filter(f) })}
          className="me-1 inline-flex size-6 items-center justify-center rounded-full text-ink-4 hover:bg-subtle hover:text-ink"
        >
          <IconClose size={12} />
        </button>
      )}
    </span>
  );
}

export function ReportFilterBar({
  def,
  state,
  onChange,
  labels,
  ctx,
  options,
  columns,
  search,
  onSearch,
  searchRef,
  extra,
  sheetOpen,
  onSheetOpen,
  groupRef,
  chartable = true,
}: ReportFilterBarProps) {
  const { tl } = useReportsT();
  const summary = useFilterSummary(def, labels, options, ctx);
  const setCount = def.filters.filter((f) =>
    isFilterSet(state.filters[f.key]),
  ).length;
  const isSales = def.key === "sales";
  const groupItems = useMemo(
    () => [
      ...(isSales ? [] : [{ value: "__none", label: tl("viewer.noGrouping") }]),
      ...def.group_by.map((g) => ({ value: g.key, label: labels.group(g) })),
    ],
    [def.group_by, labels, isSales, tl],
  );
  const shown =
    state.columns ??
    columns.filter((c) => c.default_visible || c.pinned).map((c) => c.key);
  const columnItems: MenuEntry[] = [
    { kind: "label", key: "l", label: tl("viewer.columns") },
    ...columns
      .filter((c) => !c.pinned)
      .map((c): MenuEntry => ({
        kind: "check",
        key: c.key,
        label: labels.column(c),
        checked: shown.includes(c.key),
        onCheckedChange: (on) => {
          const base = shown.filter((k) => columns.some((x) => x.key === k));
          const next = on
            ? columns
                .filter((x) => base.includes(x.key) || x.key === c.key)
                .map((x) => x.key)
            : base.filter((k) => k !== c.key);
          onChange({ columns: next });
        },
      })),
    { kind: "separator", key: "s" },
    {
      key: "reset",
      label: tl("viewer.resetColumns"),
      onSelect: () => onChange({ columns: null }),
    },
  ];
  const clearAll = () => onChange({ filters: {} });

  const groupSelect = def.group_by.length > 0 && (
    <label className="inline-flex items-center gap-2 text-[12.5px] text-ink-4">
      <IconGroup size={14} aria-hidden="true" />
      <span className="max-md:sr-only">
        {isSales ? tl("viewer.analyseBy") : tl("viewer.groupBy")}
      </span>
      <select
        ref={groupRef}
        aria-label={isSales ? tl("viewer.analyseBy") : tl("viewer.groupBy")}
        value={state.group_by ?? "__none"}
        onChange={(e) =>
          onChange({
            group_by: e.target.value === "__none" ? null : e.target.value,
          })
        }
        className="h-8 rounded-control border border-control bg-panel pe-7 ps-2.5 text-[12.5px] font-medium text-ink-2 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-action touch:h-11"
      >
        {groupItems.map((g) => (
          <option key={g.value} value={g.value}>
            {g.label}
          </option>
        ))}
      </select>
    </label>
  );

  const showToggle = def.chart && chartable && (
    <Segmented
      size="sm"
      label={tl("viewer.showLabel")}
      value={state.show}
      onChange={(k) => onChange({ show: k })}
      items={[
        {
          key: "both",
          label: (
            <>
              <span className="max-md:hidden">{tl("viewer.show.both")}</span>
              <span className="md:hidden">{tl("viewer.show.bothShort")}</span>
            </>
          ),
        },
        { key: "chart", label: tl("viewer.show.chart") },
        { key: "table", label: tl("viewer.show.table") },
      ]}
    />
  );

  return (
    <div className="flex flex-col gap-2.5" data-report-filters="">
      {/* desktop and tablet */}
      <div className="flex flex-wrap items-center gap-2 max-md:hidden">
        <div className="w-[220px]">
          <TextInput
            ref={searchRef}
            type="search"
            value={search}
            onChange={onSearch}
            label={tl("viewer.search")}
            labelHidden
            placeholder={tl("viewer.searchPlaceholder")}
            leading={<IconSearch size={14} />}
          />
        </div>
        {def.filters.map((f) => (
          <FilterChip
            key={f.key}
            def={def}
            filterKey={f.key}
            state={state}
            onChange={onChange}
            labels={labels}
            ctx={ctx}
            options={options(f.key)}
            summary={summary(f.key, state.filters[f.key])}
          />
        ))}
        {setCount > 0 && (
          <Button variant="link" size="sm" onClick={clearAll}>
            {tl("viewer.empty.clear")}
          </Button>
        )}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {extra}
          {groupSelect}
          {!isSales && (
            <DropdownMenu
              label={tl("viewer.columns")}
              items={columnItems}
              trigger={
                <Button size="sm" icon={<IconColumns size={14} />}>
                  {tl("viewer.columns")}
                </Button>
              }
            />
          )}
          {showToggle}
        </div>
      </div>

      {/* phones */}
      <div className="flex flex-col gap-2 md:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <TextInput
              type="search"
              value={search}
              onChange={onSearch}
              label={tl("viewer.search")}
              labelHidden
              placeholder={tl("viewer.searchPlaceholder")}
              leading={<IconSearch size={14} />}
            />
          </div>
          <Button
            className="h-11 shrink-0"
            icon={<IconFilter size={15} />}
            onClick={() => onSheetOpen(true)}
            aria-label={tl("filters.ui.openSheet", { count: setCount })}
          >
            {setCount
              ? tl("filters.ui.filtersCount", { count: setCount })
              : tl("filters.ui.filters")}
          </Button>
        </div>
        {setCount > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {def.filters
              .filter((f) => isFilterSet(state.filters[f.key]))
              .map((f) => (
                <span
                  key={f.key}
                  className="inline-flex min-h-8 max-w-full items-center gap-1 rounded-full border border-action/40 bg-action/[0.06] ps-3 text-[12.5px] text-ink"
                >
                  <span className="truncate">
                    {summary(f.key, state.filters[f.key])}
                  </span>
                  <button
                    type="button"
                    aria-label={tl("filters.ui.clearOne", {
                      name: labels.filter(f),
                    })}
                    onClick={() => {
                      const next = { ...state.filters };
                      delete next[f.key];
                      onChange({ filters: next });
                    }}
                    className="inline-flex size-8 items-center justify-center rounded-full text-ink-4"
                  >
                    <IconClose size={12} />
                  </button>
                </span>
              ))}
          </div>
        )}
        <div className="flex items-center justify-between gap-2 [&>label]:min-w-0 [&>label]:flex-1 [&_select]:w-full">
          {groupSelect}
          {showToggle}
        </div>
      </div>

      <Drawer
        open={sheetOpen}
        onClose={() => onSheetOpen(false)}
        title={tl("filters.ui.filters")}
        footer={
          <div className="flex w-full gap-2">
            <Button
              className="h-11 flex-1"
              onClick={clearAll}
              disabled={!setCount}
            >
              {tl("viewer.empty.clear")}
            </Button>
            <Button
              variant="primary"
              className="h-11 flex-1"
              onClick={() => onSheetOpen(false)}
            >
              {tl("filters.ui.showResults")}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-5 px-5 py-4">
          {def.filters.map((f) => (
            <section key={f.key} className="flex flex-col gap-2">
              {(f.type === "date_range" ||
                f.type === "number_range" ||
                (f.multiple && f.type !== "text")) && (
                <h3 className="m-0 text-[13px] font-semibold text-ink">
                  {labels.filter(f)}
                </h3>
              )}
              <FilterEditor
                def={def}
                filterKey={f.key}
                value={state.filters[f.key]}
                onChange={(v) => {
                  const next = { ...state.filters };
                  if (v === undefined) delete next[f.key];
                  else next[f.key] = v;
                  onChange({ filters: next });
                }}
                options={options(f.key)}
                ctx={ctx}
                labels={labels}
              />
            </section>
          ))}
        </div>
      </Drawer>
    </div>
  );
}
