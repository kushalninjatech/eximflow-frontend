import type { Tone } from "@/lib/api/core/types";
import { formatDuration } from "@/lib/format";

/** "2h 10m", "4h", "1d"; past expiry reads "expired". */
export function shortDuration(ms: number): string {
  if (ms <= 0) return "expired";
  return formatDuration(ms).replace(/ 0m$/, "");
}

export function expiryClass(tone: Tone): string {
  return tone === "block" ? "text-block" : tone === "warn" ? "text-warn-ink" : "text-ink-4";
}

export const CHANNEL_LABEL = { email: "Email", whatsapp: "WhatsApp", decision: "Decision" } as const;
