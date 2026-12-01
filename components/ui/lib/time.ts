/**
 * Time helpers for the primitives, on top of lib/format (f0-core): relative times, zone-aware absolute
 * times, countdown tone and duration parts.
 */
import { countdownTone as toneFor, formatDateTime, formatRelative } from "@/lib/format";

/** "in 6 h", "3 d ago", "now" in the locale. */
export function relativeTime(iso: string, now: number, locale?: string): string {
  return formatRelative(iso, now, locale);
}

/** "Tue 2 Dec, 14:30 GMT+5:30" in a zone. */
export function absoluteTime(iso: string, tz: string, locale?: string, withZone = false): string {
  return formatDateTime(iso, { timeZone: tz, zone: withZone, locale });
}

/** Countdown tone: > 48 h neutral, ≤ 48 h warn, ≤ 6 h or missed block (plan §3.5). */
export function countdownTone(msLeft: number): "neutral" | "warn" | "block" {
  const now = Date.now();
  return toneFor(new Date(now + msLeft), now);
}

/** Duration parts for clocks: { d, h, m, s }. */
export function shortDuration(ms: number): { d: number; h: number; m: number; s: number } {
  const abs = Math.abs(ms);
  return { d: Math.floor(abs / 86_400_000), h: Math.floor((abs % 86_400_000) / 3_600_000), m: Math.floor((abs % 3_600_000) / 60_000), s: Math.floor((abs % 60_000) / 1000) };
}
