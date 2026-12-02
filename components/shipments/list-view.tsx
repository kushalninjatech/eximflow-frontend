"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { Group } from "@/lib/api/core/types";
import { RISK_META, STAGE_META, transitionRefusal, useMoveShipment, type ShipmentGroupBy, type ShipmentRisk, type ShipmentStage, type ShipmentSummary } from "@/lib/api/shipments/legacy";
import { formatDuration, formatMoneyCompact } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { Board, type BoardColumn, type BoardMove } from "@/components/views";
import { Chip, PersonAvatar, PriorityMark, ProgressGlyph, StageIcon, riskText, riskTone, tripLine } from "./bits";

/** Decorative glyph next to a group's name (the name already says it). */
export function GroupGlyph({ groupBy, groupKey }: { groupBy: ShipmentGroupBy; groupKey: string }) {
  // While a new grouping loads, the previous groups are still on screen: fall back to a neutral glyph.
  const m = groupBy === "stage" ? STAGE_META[groupKey as ShipmentStage] : groupBy === "risk" ? RISK_META[groupKey as ShipmentRisk] : undefined;
  if (!m) return <ProgressGlyph color="#71717a" pct={100} />;
  return <ProgressGlyph color={m.color} pct={m.pct} dashed={"dashed" in m ? m.dashed : undefined} />;
}

export function ListView({ groups, groupBy, onNew }: { groups: Group<ShipmentSummary>[]; groupBy: ShipmentGroupBy; onNew: () => void }) {
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const now = useNow(30_000);
  return (
    <section aria-label="List" className="flex animate-up flex-col gap-1 [animation-delay:0.06s]">
      {groups.map((g) => {
        const open = !folded[groupBy + g.key];
        const panelId = `grp-${groupBy}-${g.key.replace(/\W+/g, "-")}`;
        return (
          <div key={g.key} className="flex flex-col">
            <div className="flex h-[38px] items-center rounded-control bg-canvas hover:bg-line-soft">
              <button
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setFolded((f) => ({ ...f, [groupBy + g.key]: open }))}
                className="flex h-full min-w-0 flex-1 items-center gap-[9px] pl-3.5 text-left text-[13px] text-ink"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={cn("shrink-0 text-ink-5 transition-transform", open && "rotate-90")}>
                  <path d="M8 5l10 7-10 7z" />
                </svg>
                <GroupGlyph groupBy={groupBy} groupKey={g.key} />
                <span className="truncate font-medium">{g.label}</span>
                <span className="mono text-[12.5px] text-ink-4">{g.count}</span>
                {g.sum && g.count > 0 && <span className="mono ml-auto text-[12px] text-ink-4 max-md:hidden">{formatMoneyCompact(g.sum)}</span>}
              </button>
              <button type="button" onClick={onNew} aria-label={`New shipment in ${g.label}`} className="flex h-full w-10 shrink-0 items-center justify-center text-[16px] leading-none text-ink-4 hover:text-ink">
                +
              </button>
            </div>
            {open && (
              <div id={panelId}>
                {g.items.map((r) => {
                  const ms = Date.parse(r.next_deadline.at) - now;
                  return (
                    <Link
                      key={r.id}
                      href={`/shipments/${r.id}`}
                      className="flex min-h-11 w-full items-center gap-3 border-b border-line-soft py-2 pl-5 pr-3.5 text-[13.5px] text-ink transition-colors hover:bg-subtle hover:text-ink"
                    >
                      <PriorityMark risk={r.risk} />
                      <span className="mono w-[76px] shrink-0 whitespace-nowrap text-[12.5px] text-ink-4 max-md:hidden">{r.ref}</span>
                      <StageIcon stage={r.stage} />
                      <span className="flex min-w-0 flex-1 flex-col gap-px">
                        <span className="truncate">
                          <span className="font-medium">{r.customer}</span>
                          <span className="text-ink-4 max-md:hidden"> · {r.cargo}</span>
                        </span>
                        <span className="truncate text-[12px] text-ink-4 md:hidden">
                          <span className="mono">{r.ref}</span> · {r.cargo}
                        </span>
                      </span>
                      <span className="flex shrink-0 gap-1.5 max-lg:hidden">
                        <Chip>
                          {r.pol} → {r.pod}
                        </Chip>
                        <Chip tone={riskTone[r.risk]}>{r.next_deadline.label}</Chip>
                      </span>
                      <PersonAvatar initials={r.owner.initials} name={r.owner.name} />
                      <span className={cn("mono w-[84px] shrink-0 whitespace-nowrap text-right text-[12px] max-md:hidden", riskText[r.risk])} suppressHydrationWarning>
                        {formatDuration(ms)}
                      </span>
                    </Link>
                  );
                })}
                {g.items.length === 0 && <div className="py-2.5 pl-11 pr-5 text-[12.5px] text-ink-4">Nothing here</div>}
              </div>
            )}
          </div>
        );
      })}
    </section>
  );
}

const LOCKED: Record<Exclude<ShipmentGroupBy, "stage">, string> = {
  risk: "Risk is worked out from deadlines, documents and payments, so cards can’t be dragged between these columns. Clear what’s holding a shipment up in its file, or group by stage to move shipments along.",
  customer: "The buyer comes from the order, so cards can’t be dragged between customers. Group by stage to move shipments along.",
};

export function ShipmentCard({ s }: { s: ShipmentSummary }) {
  const now = useNow(30_000);
  const ms = Date.parse(s.next_deadline.at) - now;
  // `relative` keeps the avatar's screen-reader text inside the board's scroll box.
  return (
    <span className="relative flex flex-col gap-[9px]">
      <span className="flex items-center justify-between gap-2">
        <span className="mono text-[12.5px] text-ink-4">{s.ref}</span>
        <PersonAvatar initials={s.owner.initials} name={s.owner.name} />
      </span>
      <span className="flex items-start gap-2">
        <span className="mt-0.5 flex">
          <StageIcon stage={s.stage} />
        </span>
        <span className="text-[13.5px] font-medium leading-[1.35]">{s.customer}</span>
      </span>
      <span className="text-[12.5px] leading-[1.4] text-ink-3">{s.cargo}</span>
      <span className="flex flex-wrap items-center gap-1.5">
        <Chip className="px-[5px]">
          <PriorityMark risk={s.risk} />
        </Chip>
        <Chip>
          {s.pol} → {s.pod}
        </Chip>
        <Chip tone={riskTone[s.risk]}>
          {s.next_deadline.label} ·{" "}
          <span className="mono" suppressHydrationWarning>
            {formatDuration(ms)}
          </span>
        </Chip>
      </span>
      <span className={cn("text-[12px]", s.risk === "on_track" ? "text-ink-4" : riskText[s.risk])}>
        {tripLine(s)} · docs {s.docs.done}/{s.docs.total}
      </span>
    </span>
  );
}

/**
 * Kanban of shipments. Grouped by stage, cards can be dragged one stage forward (the backend's guards are checked
 * first, so a refused drop says why); risk and customer groupings are computed and stay locked.
 * New shipments always start in planning, so columns have no "+"; the page header has New shipment.
 */
export function ShipmentBoard({ groups, groupBy, label = "Board" }: { groups: Group<ShipmentSummary>[]; groupBy: ShipmentGroupBy; label?: string }) {
  const moveShipment = useMoveShipment();
  const { mutateAsync } = moveShipment;
  const columns = useMemo<BoardColumn<ShipmentSummary>[]>(
    () =>
      groups.map((g) => ({
        key: g.key,
        label: g.label,
        items: g.items,
        glyph: <GroupGlyph groupBy={groupBy} groupKey={g.key} />,
        meta: g.sum ? formatMoneyCompact(g.sum) : undefined,
      })),
    [groups, groupBy],
  );
  const move = useMemo<BoardMove<ShipmentSummary> | undefined>(
    () =>
      groupBy === "stage"
        ? {
            check: (s, _from, to) => transitionRefusal(s, to as ShipmentStage)?.detail ?? null,
            onMove: (s, from, to) =>
              mutateAsync({ id: s.id, to: to as ShipmentStage, reason: `Moved from ${STAGE_META[from as ShipmentStage].label} to ${STAGE_META[to as ShipmentStage].label} on the board` }),
          }
        : undefined,
    [groupBy, mutateAsync],
  );
  return (
    <Board
      label={label}
      className="animate-up [animation-delay:0.06s]"
      columns={columns}
      getId={(s) => s.id}
      getLabel={(s) => `${s.ref} · ${s.customer}`}
      href={(s) => `/shipments/${s.id}`}
      renderCard={(s) => <ShipmentCard s={s} />}
      move={move}
      lockedReason={groupBy === "stage" ? undefined : LOCKED[groupBy]}
    />
  );
}
