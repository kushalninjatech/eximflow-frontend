"use client";

/**
 * Cell renderers that follow plan §3.5: money as exact decimals in tabular figures with the code muted after it,
 * dates relative with the absolute on hover, "Not stated" for blanks, "Hidden for your role" with a lock.
 */
import type { ReactNode } from "react";
import type { Money } from "@/lib/api/core/types";
import type { Tone } from "@/lib/api/core/types";
import { cn } from "@/lib/cn";
import { toneDot, toneInk } from "@/lib/tone";
import { getLocaleContext } from "@/lib/locale-context";
import { useNow } from "@/lib/use-now";
import { formatDecimal, minorUnits } from "../decimal";
import { moneyFormatLocale } from "@/lib/format";
import { IconLock } from "@/components/ui/icons";
import { usePatternsT, type PatternsT } from "../i18n";
import type { TotalValue } from "./totals";

export function MoneyText({ value, className, muted }: { value: Money | null | undefined; className?: string; muted?: boolean }) {
  const t = usePatternsT();
  if (!value) return <NotStated />;
  return (
    <span className={cn("mono whitespace-nowrap", className)}>
      <span className={muted ? "text-ink-3" : "text-ink"}>{formatDecimal(value.amount, { scale: minorUnits(value.currency), locale: moneyFormatLocale(value.currency) })}</span>{" "}
      <span className="text-[0.9em] text-ink-4" aria-label={t("common.currency", { code: value.currency })}>
        {value.currency}
      </span>
    </span>
  );
}

export function NotStated({ className }: { className?: string }) {
  const t = usePatternsT();
  return <span className={cn("text-ink-4", className)}>{t("common.notStated")}</span>;
}

export function HiddenForRole({ className, permission }: { className?: string; permission?: string }) {
  const t = usePatternsT();
  return (
    <span className={cn("inline-flex items-center gap-1 text-[12.5px] text-ink-4", className)} title={permission ? t("common.needsPermission", { permission }) : undefined}>
      <IconLock size={12} />
      {t("common.hiddenForRole")}
    </span>
  );
}

function relative(t: PatternsT, at: number, now: number): string {
  const diff = at - now;
  const abs = Math.abs(diff);
  const m = Math.round(abs / 60_000);
  const h = Math.round(abs / 3_600_000);
  const d = Math.round(abs / 86_400_000);
  if (m < 1) return t("time.now");
  if (m < 60) return diff > 0 ? t("time.inMinutes", { count: m }) : t("time.minutesAgo", { count: m });
  if (h < 48) return diff > 0 ? t("time.inHours", { count: h }) : t("time.hoursAgo", { count: h });
  return diff > 0 ? t("time.inDays", { count: d }) : t("time.daysAgo", { count: d });
}

export function formatAbsolute(iso: string, withTime = true): string {
  const { formatLocale, timeZone } = getLocaleContext();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(`${iso}T00:00:00Z`) : new Date(iso);
  return new Intl.DateTimeFormat(formatLocale, {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime && !/^\d{4}-\d{2}-\d{2}$/.test(iso) ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: /^\d{4}-\d{2}-\d{2}$/.test(iso) ? "UTC" : timeZone,
  }).format(date);
}

/** A date or instant: "in 6 h" / "3 d ago" (relative) or "12 Dec 2026", with the absolute on hover. */
export function DateText({ value, mode = "absolute", now, className }: { value: string | null | undefined; mode?: "relative" | "absolute"; now?: number; className?: string }) {
  const t = usePatternsT();
  const live = useNow(60_000);
  const current = now ?? live;
  if (!value) return <NotStated />;
  const abs = formatAbsolute(value);
  const at = /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(`${value}T00:00:00Z`) : Date.parse(value);
  return (
    <time dir="auto" dateTime={value} title={abs} className={cn("whitespace-nowrap tabular-nums", className)}>
      {/* bdi: "3 h ago" / "12 Dec 2026" keep their reading order inside right-to-left text */}
      <bdi>{mode === "relative" ? relative(t, at, current) : formatAbsolute(value, false)}</bdi>
    </time>
  );
}

export function TotalText({ total, className }: { total: TotalValue | undefined; className?: string }) {
  const t = usePatternsT();
  if (!total || total.kind === "none") return null;
  if (total.kind === "number") return <span className={cn("mono font-medium", className)}>{formatDecimal(total.value, { locale: getLocaleContext().formatLocale })}</span>;
  if (total.kind === "money")
    return (
      <span className={cn("inline-flex flex-col items-end leading-tight", className)} title={total.base ? t("table.baseTotalHint", { currency: total.currency }) : undefined}>
        <MoneyText value={{ amount: total.amount, currency: total.currency }} className="font-semibold" />
      </span>
    );
  return (
    <span className={cn("inline-flex flex-col items-end gap-0.5 leading-tight", className)} title={t("table.mixedCurrencies")}>
      {total.parts.slice(0, 3).map((p) => (
        <MoneyText key={p.currency} value={p} className="text-[12px] font-medium" />
      ))}
      {total.parts.length > 3 && <span className="text-[11px] text-ink-4">{t("table.moreCurrencies", { count: total.parts.length - 3 })}</span>}
    </span>
  );
}

/** Status for tables and rails: a dot in the status colour and the label in the readable -ink tone. */
export function StatusText({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium", toneInk[tone], className)}>
      <span aria-hidden="true" className={cn("size-[7px] shrink-0 rounded-full", toneDot[tone])} />
      {children}
    </span>
  );
}

export function CellText({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("block min-w-0 truncate", className)}>{children}</span>;
}
