import type { Money } from "@/lib/api/core/types";
import { demoTenant } from "@/lib/auth/session";

const SYMBOL: Record<string, string> = { USD: "$", EUR: "€", GBP: "£", INR: "₹", AED: "AED ", JPY: "¥", CNY: "¥" };

/** Exact money with grouping, e.g. "$64,200.00". Money stays a decimal string until display. */
export function formatMoney(m: Money, opts: { decimals?: number } = {}): string {
  const decimals = opts.decimals ?? 2;
  const n = Number(m.amount);
  const body = Math.abs(n).toLocaleString(m.currency === "INR" ? "en-IN" : "en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  const sym = SYMBOL[m.currency] ?? `${m.currency} `;
  return `${n < 0 ? "−" : ""}${sym}${body}`;
}

/** Compact money for KPIs, e.g. "$1.84M", "$212K", "₹4.2L". */
export function formatMoneyCompact(m: Money): string {
  const n = Number(m.amount);
  const sym = SYMBOL[m.currency] ?? `${m.currency} `;
  const abs = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (m.currency === "INR") {
    if (abs >= 1e7) return `${sign}${sym}${trim(abs / 1e7)}Cr`;
    if (abs >= 1e5) return `${sign}${sym}${trim(abs / 1e5)}L`;
  }
  if (abs >= 1e6) return `${sign}${sym}${trim(abs / 1e6, 2)}M`;
  if (abs >= 1e3) return `${sign}${sym}${Math.round(abs / 1e3)}K`;
  return `${sign}${sym}${abs.toFixed(0)}`;
}

function trim(n: number, d = 1): string {
  return n.toFixed(d).replace(/\.?0+$/, "");
}

/** "14h 10m", "1d 4h", "45m"; negative durations read "overdue 3d". */
export function formatDuration(ms: number): string {
  const overdue = ms < 0;
  const abs = Math.abs(ms);
  const m = Math.floor(abs / 60_000);
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  const mm = m % 60;
  const body = d > 0 ? (h ? `${d}d ${h}h` : `${d}d`) : h > 0 ? `${h}h ${mm}m` : `${mm}m`;
  return overdue ? `overdue ${body}` : body;
}

/** "HH:MM:SS" countdown clock. */
export function formatClock(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
}

/** Times are stored in UTC and rendered in the tenant's time zone (CLAUDE.md rule 8). */
export function formatTime(iso: string, tz = demoTenant.timeZone): string {
  return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz }).format(
    new Date(iso),
  );
}

export function formatDate(iso: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }, tz = demoTenant.timeZone): string {
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: tz }).format(new Date(iso));
}

/** "Tuesday, 1 December" */
export function formatLongDate(d = new Date(), tz = demoTenant.timeZone): string {
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: tz }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")}, ${get("day")} ${get("month")}`;
}

export function greeting(d = new Date(), tz = demoTenant.timeZone): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: tz }).format(d));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** "97% confident" — confidence is always a plain percentage. */
export function formatConfidence(c: number): string {
  return `${Math.round(c * 100)}% confident`;
}

export function formatNumber(n: number | string, decimals = 0): string {
  return Number(n).toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}
