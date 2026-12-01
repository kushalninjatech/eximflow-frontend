/**
 * Relative and absolute time for the primitives (Countdown, Timeline, DiffView).
 * F0-STANDIN: fold into lib/format.ts (f0-core) once its locale-aware formatters land.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

/** "in 6 h", "3 d ago", "just now" in the locale. */
export function relativeTime(iso: string, now: number, locale = "en"): string {
  const diff = new Date(iso).getTime() - now;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  if (abs < MIN) return rtf.format(0, "second");
  if (abs < HOUR) return rtf.format(Math.round(diff / MIN), "minute");
  if (abs < DAY) return rtf.format(Math.round(diff / HOUR), "hour");
  if (abs < 30 * DAY) return rtf.format(Math.round(diff / DAY), "day");
  if (abs < 365 * DAY) return rtf.format(Math.round(diff / (30 * DAY)), "month");
  return rtf.format(Math.round(diff / (365 * DAY)), "year");
}

/** "Tue 2 Dec, 14:30" in a zone. */
export function absoluteTime(iso: string, tz: string, locale = "en", withZone = false): string {
  return new Intl.DateTimeFormat(locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: tz, timeZoneName: withZone ? "short" : undefined }).format(new Date(iso));
}

/** Countdown tone: > 48 h neutral, ≤ 48 h warn, ≤ 6 h or missed block (plan §3.5). */
export function countdownTone(msLeft: number): "neutral" | "warn" | "block" {
  if (msLeft <= 6 * HOUR) return "block";
  if (msLeft <= 48 * HOUR) return "warn";
  return "neutral";
}

/** Compact duration "1d 4h", "14h 10m", "45m", "12s". */
export function shortDuration(ms: number): { d: number; h: number; m: number; s: number } {
  const abs = Math.abs(ms);
  return { d: Math.floor(abs / DAY), h: Math.floor((abs % DAY) / HOUR), m: Math.floor((abs % HOUR) / MIN), s: Math.floor((abs % MIN) / 1000) };
}
