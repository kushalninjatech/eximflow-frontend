"use client";

// Next deadlines (cut-offs, sailings, documents, invoices, realisation, tasks): overdue first, countdown tone
// (> 48 h ink, ≤ 48 h warn, ≤ 6 h or missed block), the absolute time in the place's zone and the viewer's on hover.
import { cn } from "@/lib/cn";
import { Countdown } from "@/components/ui";
import { formatInZones } from "@/lib/format";
import type { DeadlineRead } from "@/lib/api/shipments";
import { useShipLabels, useShipT } from "../i18n";

export function DeadlineList({ deadlines, placeZone, placeLabel, limit, className }: { deadlines: readonly DeadlineRead[]; placeZone?: string; placeLabel?: string; limit?: number; className?: string }) {
  const t = useShipT();
  const L = useShipLabels();
  const sorted = [...deadlines].sort((a, b) => Number(b.overdue) - Number(a.overdue) || Date.parse(a.at) - Date.parse(b.at)).slice(0, limit);
  if (sorted.length === 0) return <p className={cn("m-0 text-[13px] text-ink-4", className)}>{t("deadline.none")}</p>;
  return (
    <ul className={cn("m-0 flex list-none flex-col p-0", className)}>
      {sorted.map((d, i) => (
        <li key={`${d.kind}-${d.at}-${i}`} className="flex items-start justify-between gap-3 border-b border-hairline py-2.5 first:pt-0 last:border-0 last:pb-0">
          <div className="min-w-0">
            <div className="truncate text-[13px] text-ink">{d.label}</div>
            <div className="mt-0.5 flex min-w-0 flex-wrap items-center gap-x-1.5 text-[11.5px] text-ink-4">
              <span className="whitespace-nowrap">{L.deadline(d.kind)}</span>
              {d.ref && <span className="mono min-w-0 max-w-[10rem] truncate text-ink-4">· {d.ref}</span>}
              {d.overdue && <span className="whitespace-nowrap font-semibold text-block-ink">· {t("deadline.overdue")}</span>}
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-0.5 pt-px">
            <Countdown to={d.at} placeTimeZone={d.kind === "cutoff" || d.kind === "sailing" ? placeZone : undefined} placeLabel={placeLabel} />
            {placeZone && (d.kind === "cutoff" || d.kind === "sailing") && <PlaceAndViewer at={d.at} zone={placeZone} />}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Port deadlines say their zone out loud: "1 Dec, 18:00 IST" and, when it differs, the viewer's "13:30 CET". */
function PlaceAndViewer({ at, zone }: { at: string; zone: string }) {
  const z = formatInZones(at, zone);
  return (
    <time dateTime={at} suppressHydrationWarning data-testid="deadline-zones" className="mono text-end text-[11px] leading-[15px] text-ink-4">
      <span className="block">{z.place}</span>
      {!z.same && <span className="block">{z.viewer}</span>}
    </time>
  );
}
