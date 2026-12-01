"use client";

import Link from "next/link";
import { useState } from "react";
import type { Group } from "@/lib/api/core/types";
import { RISK_META, STAGE_META, type ShipmentGroupBy, type ShipmentRisk, type ShipmentStage, type ShipmentSummary } from "@/lib/api/shipments";
import { formatDuration, formatMoneyCompact } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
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
            <div className="flex h-[38px] items-center rounded-control bg-[#f6f6f3] hover:bg-line-soft">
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
                      className="flex min-h-11 w-full items-center gap-3 border-b border-[#f2f2ef] py-2 pl-5 pr-3.5 text-[13.5px] text-ink transition-colors hover:bg-subtle hover:text-ink"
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

export function BoardView({ groups, groupBy, onNew }: { groups: Group<ShipmentSummary>[]; groupBy: ShipmentGroupBy; onNew: () => void }) {
  const now = useNow(30_000);
  return (
    <section aria-label="Board" className="-mx-4 animate-up overflow-x-auto px-4 pb-2.5 [animation-delay:0.06s] md:mx-0 md:px-0">
      <div className="flex w-max min-w-full items-start gap-3">
        {groups.map((g) => (
          <div key={g.key} role="group" aria-label={`${g.label}, ${g.count}`} className="flex w-[84vw] shrink-0 flex-col gap-2 rounded-card bg-[#f6f6f3] px-2 pb-2.5 pt-2 md:w-[304px]">
            <div className="flex h-[30px] items-center gap-2 px-1.5">
              <GroupGlyph groupBy={groupBy} groupKey={g.key} />
              <span className="truncate text-[13px] font-medium">{g.label}</span>
              <span className="mono text-[12.5px] text-ink-4">{g.count}</span>
              {g.sum && g.count > 0 && <span className="mono ml-auto text-[12px] text-ink-4">{formatMoneyCompact(g.sum)}</span>}
              <button type="button" onClick={onNew} aria-label={`New shipment in ${g.label}`} className={cn("flex size-7 items-center justify-center rounded-md text-[16px] leading-none text-ink-4 hover:bg-white hover:text-ink", !(g.sum && g.count > 0) && "ml-auto")}>
                +
              </button>
            </div>
            {g.items.map((r) => {
              const ms = Date.parse(r.next_deadline.at) - now;
              return (
                <Link
                  key={r.id}
                  href={`/shipments/${r.id}`}
                  className="flex flex-col gap-[9px] rounded-[10px] border border-[#e9e9e5] bg-white px-[13px] py-3 text-left text-ink shadow-[0_1px_2px_rgb(24_24_27/0.04)] transition-[border-color,box-shadow,transform] duration-200 hover:-translate-y-px hover:border-ink-6 hover:text-ink hover:shadow-[0_8px_20px_-10px_rgb(24_24_27/0.18)]"
                >
                  <span className="flex items-center justify-between gap-2">
                    <span className="mono text-[12.5px] text-ink-4">{r.ref}</span>
                    <PersonAvatar initials={r.owner.initials} name={r.owner.name} />
                  </span>
                  <span className="flex items-start gap-2">
                    <span className="mt-0.5 flex">
                      <StageIcon stage={r.stage} />
                    </span>
                    <span className="text-[13.5px] font-medium leading-[1.35]">{r.customer}</span>
                  </span>
                  <span className="text-[12.5px] leading-[1.4] text-ink-3">{r.cargo}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <Chip className="px-[5px]">
                      <PriorityMark risk={r.risk} />
                    </Chip>
                    <Chip>
                      {r.pol} → {r.pod}
                    </Chip>
                    <Chip tone={riskTone[r.risk]}>
                      {r.next_deadline.label} · <span className="mono" suppressHydrationWarning>{formatDuration(ms)}</span>
                    </Chip>
                  </span>
                  <span className={cn("text-[12px]", r.risk === "on_track" ? "text-ink-4" : riskText[r.risk])}>
                    {tripLine(r)} · docs {r.docs.done}/{r.docs.total}
                  </span>
                </Link>
              );
            })}
            {g.items.length === 0 && <div className="rounded-[10px] border border-dashed border-control py-4 text-center text-[12px] text-ink-4">Nothing here</div>}
          </div>
        ))}
      </div>
    </section>
  );
}

