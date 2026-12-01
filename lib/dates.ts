import { demoTenant } from "@/lib/auth/session";

/** Calendar days are `YYYY-MM-DD` strings in the tenant's time zone; instants stay ISO/UTC. */

export const DAY_MS = 86_400_000;

const dayFormatters = new Map<string, Intl.DateTimeFormat>();

/** YYYY-MM-DD of an instant in the tenant's time zone. */
export function dayKey(at: string | number | Date, tz = demoTenant.timeZone): string {
  let f = dayFormatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: tz });
    dayFormatters.set(tz, f);
  }
  return f.format(new Date(at));
}

export function addDays(day: string, n: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Monday of the week that contains `day`. */
export function weekStart(day: string): string {
  const d = new Date(`${day}T00:00:00Z`);
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}

export function monthStart(day: string): string {
  return `${day.slice(0, 7)}-01`;
}

export function addMonths(day: string, n: number): string {
  const d = new Date(`${monthStart(day)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}

/** The Monday-first weeks (6 × 7 days) that cover the month of `day`. */
export function monthGrid(day: string): string[] {
  const first = weekStart(monthStart(day));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

export function daysOf(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** Position of an instant inside [from, to], clamped to 0…1. */
export function frac(at: string | number, from: number, to: number): number {
  const t = typeof at === "number" ? at : Date.parse(at);
  return Math.min(1, Math.max(0, (t - from) / (to - from)));
}

/** "1 Dec", "1 Dec 2026" — for a YYYY-MM-DD day (already in tenant time). */
export function formatDay(day: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }): string {
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}
