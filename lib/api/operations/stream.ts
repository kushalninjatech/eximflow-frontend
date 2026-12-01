/**
 * Live updates for Home and work, Inbox and Messages. F0's stream registry already refetches an event's own domain
 * and record; these rules add the derived data those screens show (the operations home tiles, the calendar, the
 * communication log, open promises) so nothing needs a reload.
 */
import type { QueryKey } from "@tanstack/react-query";
import { registerStreamInvalidation } from "@/lib/api/stream/registry";
import type { StreamEvent } from "@/lib/api/stream/types";

/** Event type prefix → extra query keys to refetch. Order doesn't matter; duplicates are dropped by the registry. */
export const HOME_STREAM_RULES: readonly [prefix: string, keys: (e: StreamEvent) => QueryKey[]][] = [
  // Anything that happened shows in the activity feed (HOM-01 recent activity, HOM-03).
  ["*", () => [["activity"]]],
  // Tasks: My tasks, the home "due today" tile and task deadlines on the calendar.
  ["task.", () => [["tasks"], ["operations"], ["calendar"]]],
  ["shipment.task_", () => [["tasks"], ["operations"], ["calendar"]]],
  // Shipments: cut-offs, at-risk list, phases and the calendar.
  ["shipment.", () => [["operations"], ["calendar"]]],
  // Approvals: "decisions waiting" on the home hero; replies drafted from the inbox.
  ["approval.", () => [["operations"], ["messages"]]],
  // Money: receivables tile.
  ["payment.", () => [["operations"]]],
  ["invoice.", () => [["operations"], ["calendar"]]],
  // Inbox: lists, the open thread and its smart card; promises feed the home tiles.
  ["inbox.", (e) => [["inbox"], ...(e.type.startsWith("inbox.commitment_") ? [["operations"] as QueryKey] : [])]],
  // Sent messages: the record's communication log and the thread it replies to.
  ["message.", () => [["messages"], ["inbox"]]],
  ["outbox.", () => [["messages"], ["inbox"]]],
  ["message_template.", () => [["message-templates"]]],
  ["interaction.", () => [["interactions"]]],
  // Notifications page (the registry already refetches ["notifications"] for notification.*).
  ["notification.", () => [["notifications"]]],
];

/** The extra keys for one event (pure; what the registered rules return). */
export function homeKeysForEvent(e: StreamEvent): QueryKey[] {
  const out: QueryKey[] = [];
  for (const [prefix, fn] of HOME_STREAM_RULES) if (prefix === "*" || e.type === prefix || e.type.startsWith(prefix)) out.push(...fn(e));
  const seen = new Set<string>();
  return out.filter((k) => {
    const h = JSON.stringify(k);
    if (seen.has(h)) return false;
    seen.add(h);
    return true;
  });
}

let registered: (() => void) | null = null;

/** Register the rules once (idempotent). Returns an unregister function (tests). */
export function registerHomeStream(): () => void {
  if (registered) return registered;
  const offs = HOME_STREAM_RULES.map(([prefix, fn]) => registerStreamInvalidation(prefix, fn));
  registered = () => {
    offs.forEach((off) => off());
    registered = null;
  };
  return registered;
}
