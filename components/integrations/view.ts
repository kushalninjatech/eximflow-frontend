import type { Integration, IntegrationCategory, IntegrationStatus } from "@/lib/api/integrations/legacy";
import type { Tone } from "@/lib/api/core/types";
import { formatDate, formatTime } from "@/lib/format";

export type IntegrationsTab = "all" | "messaging" | "logistics" | "data";

export const TABS: { key: IntegrationsTab; label: string }[] = [
  { key: "all", label: "All" },
  { key: "messaging", label: "Messaging" },
  { key: "logistics", label: "Logistics" },
  { key: "data", label: "Data & finance" },
];

const TAB_CATEGORIES: Record<IntegrationsTab, IntegrationCategory[] | null> = {
  all: null,
  messaging: ["messaging"],
  logistics: ["logistics"],
  data: ["data", "finance"],
};

/** Cards for the grid: the featured local connector is shown on its own above it. */
export function visibleIntegrations(items: Integration[], tab: IntegrationsTab): Integration[] {
  const cats = TAB_CATEGORIES[tab];
  return items.filter((i) => !i.featured && (cats === null || cats.includes(i.category)));
}

const CATEGORY_LABEL: Record<IntegrationCategory, string> = { messaging: "Messaging", logistics: "Logistics", data: "Data", finance: "Finance" };

/** ⌘F search: name, category and what the app does (description, scopes, how it connects, automations using it). */
export function matchesIntegration(i: Integration, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [i.name, i.category, CATEGORY_LABEL[i.category], i.description, i.via, i.summary, ...i.scopes, ...i.used_by].filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}

export function connectedCount(items: Integration[]): number {
  return items.filter((i) => i.status === "connected").length;
}

export type CardStatus = IntegrationStatus | "connecting";

export const STATUS: Record<CardStatus, { label: string; tone: Tone }> = {
  connected: { label: "Connected", tone: "ok" },
  not_connected: { label: "Not connected", tone: "neutral" },
  planned: { label: "Planned", tone: "info" },
  needs_attention: { label: "Needs attention", tone: "warn" },
  connecting: { label: "Connecting…", tone: "info" },
};

export type Cta = { label: string; kind: "connect" | "manage" | "waitlist" | "none"; primary: boolean };

export function cta(i: Integration, connecting = false): Cta {
  if (connecting) return { label: "Connecting…", kind: "none", primary: true };
  switch (i.status) {
    case "connected":
      return { label: "Manage", kind: "manage", primary: false };
    case "planned":
      return i.waitlisted ? { label: "On the waitlist", kind: "none", primary: false } : { label: "Join waitlist", kind: "waitlist", primary: false };
    case "needs_attention":
      return { label: "Reconnect", kind: "connect", primary: true };
    default:
      return { label: "Connect", kind: "connect", primary: true };
  }
}

/** "just now", "4 min ago", "3 h ago", "2 Dec". */
export function ago(iso: string, now = Date.now()): string {
  const ms = now - Date.parse(iso);
  if (ms < 90_000) return "just now";
  const min = Math.round(ms / 60_000);
  if (min < 60) return `${min} min ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h} h ago`;
  return formatDate(iso);
}

/** Card footer line: health at a glance. */
export function footerMeta(i: Integration, now = Date.now()): string {
  if (i.status === "needs_attention" && i.error) return `failed ${formatTime(i.error.at)}`;
  if (i.status !== "connected") return "—";
  if (i.last_sync && now - Date.parse(i.last_sync) < 90_000) return "just now";
  return i.summary ?? (i.last_sync ? `synced ${ago(i.last_sync, now)}` : "—");
}

/** "09:41 today" or "28 Nov, 09:41". */
export function syncStamp(iso: string, now = Date.now()): string {
  const sameDay = formatDate(iso) === formatDate(new Date(now).toISOString());
  return sameDay ? `${formatTime(iso)} today` : `${formatDate(iso)}, ${formatTime(iso)}`;
}
