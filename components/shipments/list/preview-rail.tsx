"use client";

// SHP-01 right rail (≥ 1860 px, list layout): a preview of the shipment the person is looking at — the row under
// the pointer or with keyboard focus, else the most urgent one. Header, the four tracks, key dates and the next
// deadlines from the shipment summary, with a link into the file.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ButtonLink, Flag, IconArrowRight, MoneyText, Skeleton } from "@/components/ui";
import { formatDate, formatRelative } from "@/lib/format";
import { useShipmentSummary, type ShipmentRow } from "@/lib/api/shipments";
import { RISK_ORDER, toCard } from "@/lib/api/shipments/logic";
import { portTimeZone } from "@/lib/api/shipments/logic/zones";
import { useShipT } from "../i18n";
import { DeadlineList } from "../parts/deadline-list";
import { RiskChip } from "../parts/risk-chip";
import { PhasePill, TrackLanes } from "../parts/track-lanes";

/** The previewed row id, kept outside React state so hovering rows doesn't re-render the table. */
export interface ActiveRowStore {
  get: () => string | null;
  set: (id: string | null) => void;
  subscribe: (fn: () => void) => () => void;
}

export function useActiveRowStore(): ActiveRowStore {
  const [store] = useState<ActiveRowStore>(() => {
    let value: string | null = null;
    const subs = new Set<() => void>();
    return {
      get: () => value,
      set: (id) => {
        if (id === value) return;
        value = id;
        subs.forEach((f) => f());
      },
      subscribe: (fn) => {
        subs.add(fn);
        return () => subs.delete(fn);
      },
    };
  });
  return store;
}

/** The most urgent row: highest risk, then the earliest departure. */
export function mostUrgent(rows: readonly ShipmentRow[]): ShipmentRow | null {
  let best: ShipmentRow | null = null;
  for (const r of rows) {
    if (r.status === "closed" || r.status === "cancelled") continue;
    if (!best) {
      best = r;
      continue;
    }
    const a = RISK_ORDER.indexOf(r.risk_level);
    const b = RISK_ORDER.indexOf(best.risk_level);
    if (a < b || (a === b && (r.etd ?? "9") < (best.etd ?? "9"))) best = r;
  }
  return best ?? rows[0] ?? null;
}

export function ShipmentPreviewRail({ rows, store, canSeeValue }: { rows: readonly ShipmentRow[]; store: ActiveRowStore; canSeeValue: boolean }) {
  const t = useShipT();
  const activeId = useSyncExternalStore(store.subscribe, store.get, () => null);
  // Follow the pointer calmly: a short settle time so sweeping across rows doesn't flicker the rail.
  const [shownId, setShownId] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setShownId(activeId), 90);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [activeId]);

  const row = rows.find((r) => r.id === shownId) ?? mostUrgent(rows);
  const summary = useShipmentSummary(row?.id ?? null, { enabled: !!row });

  if (!row) return null;
  const card = toCard(row);
  const s = summary.data?.shipment_id === row.id ? summary.data : null;
  const zone = portTimeZone(row.pol) ?? undefined;

  return (
    <aside aria-label={t("list.preview.label", { ref: row.ref })} data-testid="shipment-preview" className="flex min-h-0 w-[340px] shrink-0 flex-col overflow-hidden rounded-card border border-hairline bg-panel shadow-raise">
      <div key={row.id} className="flex min-h-0 flex-1 animate-fade flex-col overflow-y-auto">
        <header className="flex flex-col gap-2.5 border-b border-hairline px-5 pb-4 pt-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4">{t("list.preview.title")}</span>
            <span className="flex items-center gap-1.5">
              {card.direction === "import" && <span className="rounded-full border border-line bg-subtle px-1.5 text-[10.5px] font-semibold text-ink-2">{t("direction.import")}</span>}
              <PhasePill phase={row.phase} size="sm" />
            </span>
          </div>
          <div className="mono text-[20px] font-semibold leading-tight tracking-[-0.01em] text-ink">{row.ref}</div>
          <div className="flex min-w-0 items-center gap-1.5 text-[13px] text-ink-2">
            {row.destination_country && <Flag country={row.destination_country} size={14} />}
            <span className="truncate">{card.customer}</span>
          </div>
          <div className="mono truncate text-[12px] text-ink-4">
            {[row.pol ?? "—", row.pod ?? "—"].join(" → ")}
            {card.vessel ? ` · ${card.vessel}` : ""}
          </div>
          <RiskChip level={row.risk_level} reasons={row.risk_reasons} refLabel={row.ref} className="self-start" />
        </header>

        <section aria-label={t("tracks.lanesLabel")} className="border-b border-hairline px-3 py-3">
          <TrackLanes tracks={row.tracks} size="phone" onHold={row.status === "on_hold"} />
        </section>

        <dl className="m-0 grid grid-cols-3 gap-3 border-b border-hairline px-5 py-3.5 text-[13px]">
          <Fact label={t("list.col.etd")}>{row.etd ? <span suppressHydrationWarning title={formatRelative(row.etd)}>{formatDate(row.etd)}</span> : "—"}</Fact>
          <Fact label={t("list.col.eta")}>{row.eta ? <span suppressHydrationWarning title={formatRelative(row.eta)}>{formatDate(row.eta)}</span> : "—"}</Fact>
          <Fact label={t("list.col.value")}>{card.value ? <MoneyText amount={card.value.amount} currency={card.value.currency} size="sm" hidden={!canSeeValue} compact /> : "—"}</Fact>
        </dl>

        <section className="flex flex-col gap-2.5 px-5 py-3.5">
          <h3 className="m-0 flex items-baseline gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4">
            {t("list.preview.deadlines")}
            {s && <span className="mono font-normal">{s.next_deadlines.length}</span>}
          </h3>
          {s ? (
            <DeadlineList deadlines={s.next_deadlines} placeZone={zone} placeLabel={row.pol ?? undefined} limit={4} />
          ) : (
            <div className="flex flex-col gap-3" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="ms-auto h-4 w-10" />
                </div>
              ))}
            </div>
          )}
          {s && (s.open_tasks > 0 || s.overdue_tasks > 0) && (
            <p className="m-0 text-[12.5px] text-ink-3">
              {t("list.preview.tasks", { count: s.open_tasks })}
              {s.overdue_tasks > 0 && <span className="text-block-ink"> · {t("list.preview.overdue", { count: s.overdue_tasks })}</span>}
            </p>
          )}
        </section>
      </div>
      <footer className="border-t border-hairline px-5 py-3">
        <ButtonLink href={card.href} variant="secondary" size="sm" className="w-full justify-center" iconEnd={<IconArrowRight size={14} />}>
          {t("list.preview.open", { ref: row.ref })}
        </ButtonLink>
      </footer>
    </aside>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-4">{label}</dt>
      <dd className="m-0 mt-1 truncate tabular-nums text-ink">{children}</dd>
    </div>
  );
}
