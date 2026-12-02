"use client";

// Route card (canvas board 2): POL → POD with names, the lane drawn as an arc with the vessel at its voyage
// progress, carrier · vessel · transit days on the arc, ETD/ETA in each port's own time (the viewer's on hover),
// and "36 h late" when tracking says so.
import { cn } from "@/lib/cn";
import { Tooltip, IconVessel, Flag } from "@/components/ui";
import { formatDate, formatInZones } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { portTimeZone, voyageProgress } from "@/lib/api/shipments/logic";
import { useShipT } from "../i18n";

export interface RouteCardProps {
  pol: string | null;
  pod: string | null;
  polName?: string | null;
  podName?: string | null;
  etd: string | null;
  eta: string | null;
  /** Departure / arrival happened (actual times known). */
  sailed?: boolean;
  arrived?: boolean;
  vessel?: string | null;
  carrier?: string | null;
  mode?: string;
  delayHours?: number | null;
  className?: string;
}

function Stamp({ iso, code, label }: { iso: string | null; code: string | null; label: string }) {
  const t = useShipT();
  if (!iso) return <span className="text-[12.5px] text-ink-4">{label} · {t("route.notSet")}</span>;
  const zone = portTimeZone(code) ?? undefined;
  const z = zone ? formatInZones(iso, zone) : null;
  const text = `${label} ${formatDate(iso, { day: "2-digit", month: "short" }, zone)}`;
  return (
    <Tooltip content={z ? <span className="whitespace-pre-line">{z.same ? z.place : `${t("route.placeTime", { time: z.place })}\n${t("route.yourTime", { time: z.viewer })}`}</span> : null}>
      <span suppressHydrationWarning tabIndex={z ? 0 : -1} className="mono rounded-sm text-[12.5px] tabular-nums text-ink-2">
        {text}
      </span>
    </Tooltip>
  );
}

const P0 = [0, 34];
const P1 = [50, 2];
const P2 = [100, 34];
function at(tt: number): [number, number] {
  const u = 1 - tt;
  return [u * u * P0[0] + 2 * u * tt * P1[0] + tt * tt * P2[0], u * u * P0[1] + 2 * u * tt * P1[1] + tt * tt * P2[1]];
}

export function RouteCard(p: RouteCardProps) {
  const t = useShipT();
  const now = useNow(60_000);
  const raw = voyageProgress({ etd: p.etd, eta: p.eta }, now);
  const progress = p.arrived ? 1 : p.sailed ? Math.min(0.97, Math.max(0.03, raw ?? 0.5)) : 0;
  const [x, y] = at(progress);
  // The travelled part of the arc: the quadratic split at `progress` (de Casteljau).
  const sub = { c: [P0[0] + (P1[0] - P0[0]) * progress, P0[1] + (P1[1] - P0[1]) * progress], e: [x, y] };
  const caption = [p.carrier, p.vessel, p.etd && p.eta ? t("route.transitDays", { days: Math.max(1, Math.round((Date.parse(p.eta) - Date.parse(p.etd)) / 86_400_000)) }) : null].filter(Boolean).join(" · ");
  const country = (code: string | null) => (code && code.length >= 2 ? code.slice(0, 2) : null);

  const end = (code: string | null, name: string | null | undefined, iso: string | null, label: string, align: "start" | "end") => (
    <div className={cn("flex min-w-0 flex-col gap-0.5", align === "end" && "items-end text-end")}>
      <span className="mono text-[20px] font-semibold leading-7 tracking-[-0.01em] text-ink md:text-[22px]">{code ?? "—"}</span>
      <span className={cn("flex min-w-0 items-center gap-1.5 text-[12.5px] text-ink-3", align === "end" && "flex-row-reverse")}>
        {country(code) && <Flag country={country(code)!} size={14} />}
        <span className="truncate">{name ?? t("route.portUnknown")}</span>
      </span>
      <Stamp iso={iso} code={code} label={label} />
    </div>
  );

  return (
    <section aria-label={t("route.title")} className={cn("relative overflow-hidden rounded-card border border-hairline bg-panel px-4 py-4 shadow-raise md:px-6 md:py-5", p.className)}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-[radial-gradient(60%_100%_at_50%_100%,color-mix(in_oklab,var(--color-action)_7%,transparent),transparent)]" />
      <div className="relative grid grid-cols-[minmax(0,auto)_1fr_minmax(0,auto)] items-start gap-3 md:gap-6">
        {end(p.pol, p.polName, p.etd, t("route.etd"), "start")}
        <div className="relative mt-2 min-w-0 max-sm:hidden">
          {caption && <div className="mb-1 truncate text-center text-[12px] text-ink-4">{caption}</div>}
          <div className="relative h-10">
            <svg viewBox="0 0 100 36" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible rtl:-scale-x-100" aria-hidden="true">
              <path d={`M${P0} Q${P1} ${P2}`} fill="none" stroke="var(--color-action)" strokeOpacity="0.45" strokeWidth="1.5" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />
              {progress > 0 && <path d={`M${P0} Q${sub.c} ${sub.e}`} fill="none" stroke="var(--color-action)" strokeWidth="2" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
            </svg>
            <span
              className={cn("absolute flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-panel shadow-lift transition-[left,top] duration-700 [transition-timing-function:var(--ease-out-expo)] rtl:translate-x-1/2", p.sailed && !p.arrived ? "bg-ink text-on-ink" : "bg-subtle text-ink-3")}
              style={{ insetInlineStart: `${x}%`, top: `${(y / 36) * 100}%` }}
            >
              <IconVessel size={13} />
            </span>
          </div>
        </div>
        {end(p.pod, p.podName, p.eta, t("route.eta"), "end")}
      </div>
      {(caption || (p.delayHours ?? 0) > 0) && (
        <div className="relative mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
          {caption && <span className="truncate text-ink-4 sm:hidden">{caption}</span>}
          {(p.delayHours ?? 0) > 0 && <span className="font-semibold text-warn-ink">{t("route.late", { hours: Math.round(p.delayHours!) })}</span>}
        </div>
      )}
    </section>
  );
}
