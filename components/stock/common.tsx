"use client";

/** Stock display bits: QC pill, expiry text, quantities. */
import { Pill, StatusLabel, unitLabel } from "@/components/ui";
import { formatDate, formatDecimal } from "@/lib/format";
import { useLooseT } from "@/components/products/shared";
import { expiryState, type QcStatus } from "@/lib/api/stock";
import type { Tone } from "@/lib/api/core/types";

export const QC_TONE: Record<QcStatus, Tone> = { pending: "warn", passed: "ok", failed: "block", on_hold: "warn" };

export function QcPill({ status }: { status: QcStatus }) {
  const lt = useLooseT("purchasing");
  return <Pill tone={QC_TONE[status]}>{lt(`qc.${status}`)}</Pill>;
}

/** A quantity with grouping, keeping up to 3 places of its own precision. */
export function qtyText(value: string): string {
  return formatDecimal(value, Math.min(3, (value.split(".")[1] ?? "").replace(/0+$/, "").length));
}

export function Qty({ value, unit, strong, muted }: { value: string; unit?: string; strong?: boolean; muted?: boolean }) {
  const places = Math.min(3, (value.split(".")[1] ?? "").replace(/0+$/, "").length);
  return (
    <span className={`mono tabular whitespace-nowrap ${muted ? "text-ink-4" : strong ? "font-medium text-ink" : "text-ink-2"}`}>
      {formatDecimal(value, places)}
      {unit && <span className="ms-1 text-[0.88em] text-ink-4">{unitLabel(unit)}</span>}
    </span>
  );
}

export function ExpiryText({ date, today }: { date: string | null; today: string }) {
  const lt = useLooseT("purchasing");
  const s = expiryState(date, today);
  if (s === "none" || !date) return <span className="text-ink-4">{lt("expiry.none")}</span>;
  const d = formatDate(`${date}T00:00:00Z`, { day: "numeric", month: "short", year: "numeric" }, "UTC");
  const cls = s === "expired" ? "text-block-ink" : s === "expiring" ? "text-warn-ink" : "text-ink-2";
  return <span className={`whitespace-nowrap ${cls}`}>{lt(`expiry.${s}`, { date: d })}</span>;
}

export { StatusLabel };
