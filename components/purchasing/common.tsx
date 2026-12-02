"use client";

/** Bits the purchasing and stock screens share: status tones, money that may be withheld, cargo-ready countdown. */
import { HiddenForRole, StatusText } from "@/components/patterns";
import { formatDate, formatDecimal } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { Tone } from "@/lib/api/core/types";
import { cargoReadyTone, minorUnits, type PurchaseOrderStatus } from "@/lib/api/purchasing";
import { useLooseT } from "@/components/products/shared";

export const PO_TONE: Record<PurchaseOrderStatus, Tone> = {
  draft: "neutral",
  issued: "info",
  acknowledged: "info",
  in_production: "warn",
  ready: "ok",
  dispatched: "ok",
  closed: "neutral",
  cancelled: "block",
};

export function PoStatus({ status }: { status: PurchaseOrderStatus }) {
  const lt = useLooseT("purchasing");
  return <StatusText tone={PO_TONE[status]}>{lt(`status.${status}`)}</StatusText>;
}

/** An amount in its currency's minor units, or "Hidden for your role". */
export function Amount({ amount, currency, hidden, className, strong }: { amount: string | null | undefined; currency: string; hidden?: boolean; className?: string; strong?: boolean }) {
  if (hidden) return <HiddenForRole />;
  if (amount === null || amount === undefined || amount === "") return <span className="text-ink-4">—</span>;
  return (
    <span className={`mono tabular whitespace-nowrap ${className ?? ""}`}>
      <span className={strong ? "font-semibold text-ink" : "text-ink"}>{formatDecimal(amount, minorUnits(currency) ?? 2)}</span> <span className="text-[0.9em] text-ink-4">{currency}</span>
    </span>
  );
}

/** Cargo-ready date with its countdown tone (≤ 7 days amber, overdue red). */
export function CargoReady({ date, days }: { date: string | null; days: number | null }) {
  const t = useT("purchasing");
  if (!date) return <span className="text-ink-4">{t("common.notSet")}</span>;
  const tone = cargoReadyTone(days);
  const cls = tone === "block" ? "text-block-ink" : tone === "warn" ? "text-warn-ink" : "text-ink-2";
  const label = formatDate(`${date}T00:00:00Z`, { day: "numeric", month: "short" }, "UTC");
  return (
    <span className={`whitespace-nowrap ${cls}`} title={date}>
      <bdi>{label}</bdi>
      {days !== null && <span dir="auto" className="ms-1.5 text-[12px]">{days < 0 ? t("common.overdueDays", { count: -days }) : days === 0 ? t("common.today") : t("common.inDays", { count: days })}</span>}
    </span>
  );
}
