import type { ThreadRow, ThreadStatus } from "./types";

export const THREAD_STATUSES: { key: ThreadStatus; label: string }[] = [
  { key: "needs_action", label: "Needs action" },
  { key: "waiting", label: "Waiting on them" },
  { key: "done", label: "Done" },
];

export const STATUS_LABEL: Record<ThreadStatus, string> = { needs_action: "Needs action", waiting: "Waiting on them", done: "Done" };

export const HELD_REASON = "Held as possible fraud — mark it as fraud or verify the sender before closing it";
export const NO_REPLY_REASON = "Nothing has been sent yet — draft a reply first";

/**
 * Why a thread can't move to `to`, or null when it can. The mock adapter applies the same rules as the backend,
 * so the board can refuse a drop before calling the server.
 */
export function statusRefusal(t: Pick<ThreadRow, "status" | "has_reply" | "security_status">, to: ThreadStatus): string | null {
  if (t.status === to) return null;
  if (to === "done" && t.security_status === "held") return HELD_REASON;
  if (to === "waiting" && !t.has_reply) return NO_REPLY_REASON;
  return null;
}
