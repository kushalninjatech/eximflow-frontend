"use client";

/**
 * Sidebar and tab badges: work waiting on this person.
 * approvals, inbox, tasks: F0 core's nav counts (GET /me/nav-counts) · notifications: GET /notifications unread_count.
 */
import { useMemo } from "react";
import { useNavCounts } from "@/lib/api/me";
import { useUnreadNotifications } from "@/lib/api/notifications";
import type { CountKey } from "./nav";

export function useCounts(): Partial<Record<CountKey, number>> {
  const { data: nav } = useNavCounts();
  const notifications = useUnreadNotifications();
  return useMemo(() => ({ approvals: nav?.approvals, inbox: nav?.inbox, tasks: nav?.tasks, notifications }), [nav?.approvals, nav?.inbox, nav?.tasks, notifications]);
}
