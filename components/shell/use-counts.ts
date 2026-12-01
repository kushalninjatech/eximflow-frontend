"use client";

/**
 * Sidebar and tab badges: work waiting on this person.
 * approvals + inbox: GET /me nav counts (F0 core) · notifications: GET /notifications unread_count ·
 * tasks: GET /tasks?assignee=me&open=true&due_before=now (overdue).
 */
import { useMemo } from "react";
import { getApiMode, hasMockOp } from "@/lib/api/core";
import { useOp } from "@/lib/api/core/hooks";
import { useNavCounts } from "@/lib/api/me";
import { useNow } from "@/lib/use-now";
import { useUnreadNotifications } from "@/lib/api/notifications";
import type { CountKey } from "./nav";

/** Overdue tasks in the demo until the tasks module registers its mock. */
const DEMO_OVERDUE_TASKS = 3;

function useOverdueTasks(): number {
  const live = getApiMode() === "http" || hasMockOp("list_tasks");
  // Rounded to the minute so the key stays stable between renders.
  const now = useNow(60_000);
  const dueBefore = new Date(Math.floor(now / 60_000) * 60_000).toISOString();
  const q = useOp("list_tasks", { query: { assignee: "me", open: true, due_before: dueBefore, limit: 100 } }, { enabled: live, staleTime: 60_000 });
  if (!live) return DEMO_OVERDUE_TASKS;
  return q.data?.items?.length ?? 0;
}

export function useCounts(): Partial<Record<CountKey, number>> {
  const { data: nav } = useNavCounts();
  const notifications = useUnreadNotifications();
  const tasks = useOverdueTasks();
  return useMemo(() => ({ approvals: nav?.approvals, inbox: nav?.inbox, notifications, tasks }), [nav?.approvals, nav?.inbox, notifications, tasks]);
}
