import type { Money, Quantity, Tone } from "@/lib/api/core/types";
import { formatMoney, formatMoneyCompact, formatNumber } from "@/lib/format";
import { C } from "./views/parts";

/** "2 h ago", "1 d ago", "just now". */
export function formatAgo(iso: string, now = Date.now()): string {
  const ms = Math.max(0, now - Date.parse(iso));
  const m = Math.floor(ms / 60_000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} h ago`;
  return `${Math.floor(h / 24)} d ago`;
}

/** Quantity with its unit: "10,000 kg", "2 × 20′". The value stays a decimal string. */
export function formatQuantity(q: Quantity): string {
  const [int, frac] = q.value.split(".");
  const decimals = frac && /[1-9]/.test(frac) ? frac.replace(/0+$/, "").length : 0;
  return `${formatNumber(decimals ? q.value : int, decimals)} ${q.unit}`;
}

/** Exact money: cents only when there are cents ("$96,000", "$9.60"). */
export function formatMoneyExact(m: Money): string {
  const frac = m.amount.split(".")[1] ?? "";
  return formatMoney(m, { decimals: /[1-9]/.test(frac) ? 2 : 0 });
}

/** Compact group/KPI total; one figure per currency, "~" when any value is an estimate. */
export function formatSums(sums: Money[], estimated = false): string {
  if (sums.length === 0) return "";
  return (estimated ? "~" : "") + sums.map(formatMoneyCompact).join(" + ");
}

export const toneColor: Record<Tone, string> = {
  block: C.block,
  warn: C.warn,
  ok: C.ok,
  info: C.action,
  neutral: C.ink4,
};
