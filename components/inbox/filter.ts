import type { ThreadRow } from "@/lib/api/inbox/legacy";

/** Text a thread is found by: sender, subject and what it is linked to. */
function haystack(t: ThreadRow): string {
  return [t.from, t.subject, t.link?.label, t.link?.id, t.link?.line, t.unlinked_label].filter(Boolean).join(" ").toLowerCase();
}

/** Every word of the query must appear somewhere in the sender, subject or linked reference. */
export function matchesThreadSearch(t: ThreadRow, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = haystack(t);
  return words.every((w) => text.includes(w));
}

export function searchThreads(rows: ThreadRow[], query: string): ThreadRow[] {
  return query.trim() ? rows.filter((t) => matchesThreadSearch(t, query)) : rows;
}
