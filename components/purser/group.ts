import type { ConversationSummary } from "@/lib/api/purser/legacy";
import { demoTenant } from "@/lib/auth/session";

export interface ConversationGroup {
  label: "Today" | "This week" | "Earlier";
  items: ConversationSummary[];
}

function dayKey(d: Date, tz: string): string {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: tz }).format(d);
}

/** History sidebar groups: Today (tenant time zone), This week (last 7 days), Earlier. Newest first. */
export function groupConversations(items: ConversationSummary[], now = Date.now(), tz = demoTenant.timeZone): ConversationGroup[] {
  const today = dayKey(new Date(now), tz);
  const sorted = [...items].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at));
  const groups: ConversationGroup[] = [
    { label: "Today", items: [] },
    { label: "This week", items: [] },
    { label: "Earlier", items: [] },
  ];
  for (const c of sorted) {
    const at = Date.parse(c.updated_at);
    if (dayKey(new Date(at), tz) === today) groups[0].items.push(c);
    else if (now - at < 7 * 24 * 3_600_000) groups[1].items.push(c);
    else groups[2].items.push(c);
  }
  return groups.filter((g) => g.items.length > 0);
}
