"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  DEFAULT_PREFERENCE,
  PORTS,
  RISKS,
  RISK_META,
  STAGES,
  STAGE_META,
  TIMELINE_WINDOW,
  addDays,
  currentWeek,
  dayKey,
  useSaveViewPreference,
  useShipmentCalendar,
  useShipmentMap,
  useShipmentTimeline,
  useShipments,
  useViewPreference,
  visibleGroups,
  type ShipmentFilters,
  type ShipmentGroupBy,
  type ShipmentLayout,
  type ShipmentRisk,
  type ShipmentStage,
  type ViewPreference,
} from "@/lib/api/shipments";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { Button, ButtonLink } from "@/components/ui/button";
import { IconClose } from "@/components/ui/icons";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { Popover, SegButtons, Switch } from "./bits";
import { CalendarView } from "./calendar-view";
import { BoardView, ListView } from "./list-view";
import { MapView } from "./map-view";
import { NewShipmentDialog } from "./new-shipment-dialog";
import { TimelineView } from "./timeline-view";

const LAYOUTS: { key: ShipmentLayout; label: string }[] = [
  { key: "list", label: "List" },
  { key: "board", label: "Board" },
  { key: "timeline", label: "Timeline" },
  { key: "calendar", label: "Calendar" },
  { key: "map", label: "Map" },
];
const GROUPS: { key: ShipmentGroupBy; label: string }[] = [
  { key: "stage", label: "Stage" },
  { key: "risk", label: "Risk" },
  { key: "customer", label: "Customer" },
];

const EMPTY: Required<ShipmentFilters> = { view: "all", stage: "", risk: "", customer: "", cargo: "", port: "", q: "" };
const DAY = 86_400_000;

/** Drop empty values so equal filters share one query key. */
function clean(f: ShipmentFilters): ShipmentFilters {
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== "" && v !== undefined)) as ShipmentFilters;
}

const iconBtn = "press flex size-8 shrink-0 items-center justify-center rounded-full border border-control text-ink-3 hover:bg-canvas max-md:size-11";
const dashedChip = "press inline-flex h-[26px] items-center gap-1 rounded-[13px] border border-dashed border-ink-6 bg-white px-2.5 text-[12px] text-ink-3 hover:bg-subtle max-md:h-11 max-md:rounded-full max-md:px-3.5";

export function ShipmentsScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const now = useNow(60_000);

  const prefQ = useViewPreference();
  const pref: ViewPreference = prefQ.data ?? DEFAULT_PREFERENCE;
  const savePref = useSaveViewPreference();
  const updatePref = useCallback((patch: Partial<ViewPreference>) => savePref.mutate({ ...pref, ...patch }), [pref, savePref]);

  const [filters, setFilters] = useState<Required<ShipmentFilters>>(EMPTY);
  const [customKey, setCustomKey] = useState<string | null>(null);
  const [pop, setPop] = useState<null | "display" | "filter" | "port" | "customer">(null);
  const [saveOpen, setSaveOpen] = useState(false);
  const [newOpen, setNewOpen] = useState(false);
  const [week, setWeek] = useState(() => currentWeek());

  const q = useMemo(() => clean(filters), [filters]);
  const layout = pref.layout;
  const dayStart = Math.floor(now / DAY) * DAY;
  const from = new Date(dayStart - TIMELINE_WINDOW.before).toISOString();
  const to = new Date(dayStart + TIMELINE_WINDOW.after).toISOString();

  const list = useShipments(q, pref.group_by);
  const timeline = useShipmentTimeline(q, from, to, layout === "timeline");
  const calendar = useShipmentCalendar(week, q, layout === "calendar");
  const map = useShipmentMap(q, layout === "map");
  const data = list.data;

  const set = (patch: Partial<ShipmentFilters>) => {
    setFilters((f) => ({ ...f, ...patch }) as Required<ShipmentFilters>);
    setCustomKey(null);
  };
  const closePop = useCallback(() => setPop(null), []);
  const toggle = (p: NonNullable<typeof pop>) => setPop((cur) => (cur === p ? null : p));

  const wantsNew = params.get("new") === "1";
  const showNew = newOpen || wantsNew;
  const closeNew = () => {
    setNewOpen(false);
    if (wantsNew) router.replace("/shipments", { scroll: false });
  };

  const pickView = (key: string) => {
    if (key.startsWith("custom:")) {
      const sv = pref.saved_views.find((v) => `custom:${v.id}` === key);
      if (sv) setFilters({ ...EMPTY, ...sv.filters } as Required<ShipmentFilters>);
      setCustomKey(key);
    } else {
      setFilters((f) => ({ ...f, view: key }));
      setCustomKey(null);
    }
  };
  const activeView = customKey ?? filters.view;
  const extraFilters = [filters.stage, filters.risk, filters.q].filter(Boolean).length;
  const anyFilter = Object.keys(q).some((k) => k !== "view") || filters.view !== "all";

  const groups = data ? visibleGroups(data.groups, pref.show_empty) : [];
  const countLabel = data ? `${data.total} ${data.total === 1 ? "item" : "items"}${layout === "list" || layout === "board" ? ` · grouped by ${pref.group_by}` : ""}` : "";

  return (
    <>
      <PageHeader
        title="Shipments"
        meta={data ? `${data.totals.active} active · ${data.totals.attention} need attention · ${data.totals.at_sea} at sea` : undefined}
        actions={
          <>
            <ButtonLink href="/onboarding?step=import" variant="secondary" className="max-md:hidden">
              Import
            </ButtonLink>
            <Button variant="primary" onClick={() => setNewOpen(true)} className="max-md:h-11">
              New shipment
            </Button>
          </>
        }
      />
      <PageBody className="gap-4">
        {/* layout + display */}
        <div className="relative z-30 flex animate-up flex-wrap items-center justify-between gap-2">
          <div role="tablist" aria-label="Layout" className="flex flex-wrap items-center gap-1.5">
            {LAYOUTS.map((l) => {
              const on = layout === l.key;
              return (
                <button
                  key={l.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => updatePref({ layout: l.key })}
                  className={cn(
                    "inline-flex h-[30px] items-center rounded-full border border-control px-3 text-[13px] transition-colors max-md:h-11 max-md:px-3.5",
                    on ? "bg-[#f1f1ee] font-semibold text-ink" : "bg-white text-ink-3 hover:bg-[#f7f7f5]",
                  )}
                >
                  {l.label}
                </button>
              );
            })}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="mr-1 text-[12.5px] text-ink-4 max-md:hidden">{countLabel}</span>
            <button type="button" data-popover-trigger aria-label="Filter" aria-expanded={pop === "filter"} onClick={() => toggle("filter")} className={cn(iconBtn, "relative", pop === "filter" ? "bg-[#f1f1ee]" : "bg-white")}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 6h16M7 12h10M10 18h4" />
              </svg>
              {extraFilters > 0 && <span className="absolute -right-0.5 -top-0.5 flex size-4 items-center justify-center rounded-full bg-action text-[10px] font-semibold text-white">{extraFilters}</span>}
            </button>
            <button type="button" data-popover-trigger aria-label="Display options" aria-expanded={pop === "display"} onClick={() => toggle("display")} className={cn(iconBtn, pop === "display" ? "bg-[#f1f1ee]" : "bg-white")}>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
                <circle cx="16" cy="7" r="2" />
                <circle cx="10" cy="17" r="2" />
              </svg>
            </button>
          </div>

          <Popover open={pop === "display"} onClose={closePop} label="Display options" className="right-0 top-10 w-[300px] max-w-[calc(100vw-32px)] max-md:top-12">
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] text-ink-4">Layout</span>
              <SegButtons label="Layout" items={LAYOUTS} value={layout} onChange={(k) => updatePref({ layout: k })} />
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] text-ink-4">Group by</span>
              <SegButtons label="Group by" items={GROUPS} value={pref.group_by} onChange={(k) => updatePref({ group_by: k })} />
            </div>
            <div className="flex items-center justify-between gap-2.5 text-[13px] text-ink-2">
              <span>Show empty groups</span>
              <Switch label="Show empty groups" checked={pref.show_empty} onChange={(v) => updatePref({ show_empty: v })} />
            </div>
            <div className="border-t border-line-soft pt-2.5 text-[12px] text-ink-4">Saved as your view for this page. Admins can set the team default in Settings.</div>
          </Popover>

          <Popover open={pop === "filter"} onClose={closePop} label="Filters" className="right-0 top-10 w-[300px] max-w-[calc(100vw-32px)] max-md:top-12">
            <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
              Search
              <input
                type="search"
                value={filters.q}
                onChange={(e) => set({ q: e.target.value })}
                placeholder="Ref, customer, cargo or port"
                className="h-8 rounded-control border border-control px-2.5 text-[13px] text-ink outline-none focus:border-action max-md:h-11"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
              Stage
              <select value={filters.stage} onChange={(e) => set({ stage: e.target.value as ShipmentStage | "" })} className="h-8 rounded-control border border-control bg-white px-2 text-[13px] text-ink max-md:h-11">
                <option value="">Any stage</option>
                {STAGES.map((s) => (
                  <option key={s} value={s}>
                    {STAGE_META[s].label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
              Risk
              <select value={filters.risk} onChange={(e) => set({ risk: e.target.value as ShipmentRisk | "" })} className="h-8 rounded-control border border-control bg-white px-2 text-[13px] text-ink max-md:h-11">
                <option value="">Any risk</option>
                {RISKS.map((r) => (
                  <option key={r} value={r}>
                    {RISK_META[r].label}
                  </option>
                ))}
              </select>
            </label>
            <Button size="sm" onClick={() => set({ stage: "", risk: "", q: "" })} disabled={extraFilters === 0} className="max-md:h-11">
              Clear these filters
            </Button>
          </Popover>
        </div>

        {/* saved views */}
        <div className="flex animate-up flex-wrap items-center justify-between gap-2.5">
          <div role="tablist" aria-label="Saved views" className="flex flex-wrap gap-1.5">
            {(data?.views ?? []).map((v) => {
              const on = activeView === v.key;
              return (
                <button
                  key={v.key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => pickView(v.key)}
                  className={cn("press h-[30px] rounded-control border px-3 text-[12.5px] font-medium max-md:h-11", on ? "border-ink bg-ink text-white" : "border-control bg-white text-ink-2 hover:bg-subtle")}
                >
                  {v.label} <span className={cn("mono font-normal", on ? "text-ink-6" : "text-ink-4")}>{v.count}</span>
                </button>
              );
            })}
            {!data && [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[30px] w-24" />)}
          </div>
          <button type="button" onClick={() => setSaveOpen(true)} className="press h-[30px] rounded-control border border-dashed border-ink-6 bg-white px-3 text-[12.5px] text-ink-3 hover:bg-subtle max-md:h-11">
            Save current view
          </button>
        </div>

        {/* cargo / port / customer */}
        <div className="relative z-20 flex animate-up flex-wrap items-center gap-1.5 [animation-delay:0.04s]">
          <span className="mr-1 text-[12.5px] text-ink-4 max-md:hidden">Cargo</span>
          <div className="flex flex-wrap gap-1.5 max-md:hidden" role="group" aria-label="Cargo">
            {["", ...(data?.facets.cargo ?? [])].map((c) => {
              const on = filters.cargo === c;
              return (
                <button
                  key={c || "all"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ cargo: c })}
                  className={cn("press h-[26px] rounded-[13px] border px-2.5 text-[12px]", on ? "border-[#b9ddf4] bg-action-tint text-action" : "border-control bg-white text-ink-3 hover:bg-subtle")}
                >
                  {c || "All"}
                </button>
              );
            })}
          </div>
          <label className="md:hidden">
            <span className="sr-only">Cargo</span>
            <select value={filters.cargo} onChange={(e) => set({ cargo: e.target.value })} className="h-11 rounded-full border border-control bg-white px-3.5 text-[13px] text-ink-2">
              <option value="">All cargo</option>
              {(data?.facets.cargo ?? []).map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <span className="mx-1.5 h-[18px] w-px bg-control max-md:hidden" aria-hidden="true" />
          <FacetButton
            label="Port"
            value={filters.port}
            display={filters.port}
            open={pop === "port"}
            onToggle={() => toggle("port")}
            onClear={() => set({ port: "" })}
          />
          <FacetButton
            label="Customer"
            value={filters.customer}
            display={filters.customer}
            open={pop === "customer"}
            onToggle={() => toggle("customer")}
            onClear={() => set({ customer: "" })}
          />
          <span className="ml-auto text-[12.5px] text-ink-4">{data ? `${data.total} of ${data.totals.active} shown` : ""}</span>

          <Popover open={pop === "port"} onClose={closePop} label="Pick a port" className="left-0 top-9 w-[280px] max-w-[calc(100vw-32px)] gap-0 p-1.5 max-md:top-12">
            <OptionList
              options={(data?.facets.ports ?? []).map((c) => ({ value: c, label: c, sub: PORTS[c]?.name }))}
              value={filters.port}
              onPick={(v) => {
                set({ port: v });
                closePop();
              }}
            />
          </Popover>
          <Popover open={pop === "customer"} onClose={closePop} label="Pick a customer" className="left-0 top-9 w-[300px] max-w-[calc(100vw-32px)] gap-0 p-1.5 max-md:top-12 md:left-[120px]">
            <OptionList
              options={(data?.facets.customers ?? []).map((c) => ({ value: c, label: c }))}
              value={filters.customer}
              onPick={(v) => {
                set({ customer: v });
                closePop();
              }}
            />
          </Popover>
        </div>

        {/* body */}
        {list.isError ? (
          <ErrorState error={list.error} onRetry={() => list.refetch()} />
        ) : !data ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className={i % 3 === 0 ? "h-[38px]" : "h-11"} />
            ))}
          </div>
        ) : data.total === 0 && (layout === "list" || layout === "board") && !pref.show_empty ? (
          <EmptyState title="No shipments match">
            Try another view or clear the filters.{" "}
            {anyFilter && (
              <button type="button" onClick={() => { setFilters(EMPTY); setCustomKey(null); }} className="font-medium text-action hover:underline">
                Clear filters
              </button>
            )}
          </EmptyState>
        ) : layout === "list" ? (
          <ListView groups={groups} groupBy={pref.group_by} onNew={() => setNewOpen(true)} />
        ) : layout === "board" ? (
          <BoardView groups={groups} groupBy={pref.group_by} onNew={() => setNewOpen(true)} />
        ) : layout === "timeline" ? (
          <QueryBody q={timeline}>{(d) => <TimelineView data={d} now={now} />}</QueryBody>
        ) : layout === "calendar" ? (
          <QueryBody q={calendar}>
            {(d) => <CalendarView data={d} today={dayKey(now)} loading={calendar.isPlaceholderData} onWeek={(delta) => setWeek((w) => (delta === 0 ? currentWeek() : addDays(w, delta * 7)))} />}
          </QueryBody>
        ) : (
          <QueryBody q={map}>{(d) => <MapView data={d} />}</QueryBody>
        )}
      </PageBody>

      <NewShipmentDialog open={showNew} onClose={closeNew} customers={data?.facets.customers ?? []} />
      <SaveViewDialog
        open={saveOpen}
        onClose={() => setSaveOpen(false)}
        onSave={(label) => {
          const id = Math.random().toString(36).slice(2, 8);
          updatePref({ saved_views: [...pref.saved_views, { id, label, filters: q }] });
          setCustomKey(`custom:${id}`);
          setSaveOpen(false);
          toast(`Saved “${label}” to your views`);
        }}
      />
    </>
  );
}

function QueryBody<T>({ q, children }: { q: { data?: T; isError: boolean; error: unknown; refetch: () => unknown }; children: (d: T) => ReactNode }) {
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-[360px] rounded-card" />;
  return <>{children(q.data)}</>;
}

function FacetButton({ label, value, display, open, onToggle, onClear }: { label: string; value: string; display: string; open: boolean; onToggle: () => void; onClear: () => void }) {
  if (value)
    return (
      <span className="inline-flex h-[26px] items-center gap-1 rounded-[13px] border border-[#b9ddf4] bg-action-tint pl-2.5 text-[12px] text-action max-md:h-11 max-md:rounded-full max-md:pl-3.5">
        <button type="button" data-popover-trigger onClick={onToggle} aria-expanded={open} className="max-w-[180px] truncate">
          {label} · {display}
        </button>
        <button type="button" onClick={onClear} aria-label={`Clear ${label.toLowerCase()} filter`} className="flex h-full items-center px-1.5 hover:text-action-hover max-md:px-3">
          <IconClose size={11} />
        </button>
      </span>
    );
  return (
    <button type="button" data-popover-trigger onClick={onToggle} aria-expanded={open} className={dashedChip}>
      + {label}
    </button>
  );
}

function OptionList({ options, value, onPick }: { options: { value: string; label: string; sub?: string }[]; value: string; onPick: (v: string) => void }) {
  return (
    <ul role="listbox" aria-label="Options" className="m-0 flex max-h-72 list-none flex-col overflow-y-auto p-0">
      {options.map((o) => (
        <li key={o.value} role="option" aria-selected={o.value === value}>
          <button
            type="button"
            onClick={() => onPick(o.value)}
            className={cn("flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-[13px] text-ink hover:bg-canvas max-md:min-h-11", o.value === value && "bg-action-tint")}
          >
            <span className="truncate">{o.label}</span>
            {o.sub && <span className="shrink-0 text-[12px] text-ink-4">{o.sub}</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

function SaveViewDialog({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (label: string) => void }) {
  return (
    <Dialog open={open} onClose={onClose} title="Save current view" className="w-[min(420px,calc(100vw-24px))]">
      {open && <SaveViewForm onClose={onClose} onSave={onSave} />}
    </Dialog>
  );
}

function SaveViewForm({ onClose, onSave }: { onClose: () => void; onSave: (label: string) => void }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("Give the view a name.");
    onSave(name.trim());
  };
  return (
    <form onSubmit={submit} noValidate>
      <div className="flex flex-col gap-1.5 px-5 py-4">
        <label htmlFor="save-view-name" className="text-[12.5px] font-medium text-ink-2">
          Name
        </label>
        <input
          id="save-view-name"
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Pharma to Europe"
          aria-invalid={!!err}
          aria-describedby={err ? "save-view-err" : undefined}
          className="h-9 rounded-control border border-control px-2.5 text-[13.5px] outline-none focus:border-action max-md:h-11"
        />
        {err && (
          <span id="save-view-err" className="text-[12px] text-block-ink">
            {err}
          </span>
        )}
        <span className="text-[12.5px] text-ink-4">Keeps the current saved view, cargo, port, customer and filters. Only you see it.</span>
      </div>
      <div className="flex justify-end gap-2 border-t border-line-soft px-5 py-3">
        <Button onClick={onClose} className="max-md:h-11">
          Cancel
        </Button>
        <Button type="submit" variant="primary" className="max-md:h-11">
          Save view
        </Button>
      </div>
    </form>
  );
}
