"use client";

/**
 * Notifications (SH-05): GET /notifications, POST /notifications/{id}/read, POST /notifications/read-all.
 * http: the typed operations from openapi.json. mock: an in-memory list that marking read changes.
 */
import { useQueryClient } from "@tanstack/react-query";
import { defineMockOp, mockPage, mockResponse, mockNotFound } from "@/lib/api/core";
import { useOp, useOpMutation } from "@/lib/api/core/hooks";
import { seedNotifications, type NotificationRead } from "./fixtures";

export type { NotificationRead, NotificationKind } from "./fixtures";

// ---------- mock adapter ----------

let state: NotificationRead[] = seedNotifications();

/** Test helper: back to the seeded list. */
export function resetNotificationsMock(next?: NotificationRead[]): void {
  state = next ?? seedNotifications();
}

/** Mock helper: a new notification arrives (demo live updates, tests). */
export function pushNotificationMock(item: NotificationRead): void {
  state = [item, ...state];
}

defineMockOp("list_notifications", ({ query }) => {
  const items = query?.unread ? state.filter((n) => !n.read_at) : state;
  const page = mockPage(items, { cursor: query?.cursor, limit: query?.limit ?? 30 });
  return mockResponse({ ...page, unread_count: state.filter((n) => !n.read_at).length });
});

defineMockOp("mark_notification_read", ({ path }) => {
  const id = path?.notification_id;
  const hit = state.find((n) => n.id === id);
  if (!hit) mockNotFound("Notification");
  const read = { ...hit, read_at: hit.read_at ?? new Date().toISOString() };
  state = state.map((n) => (n.id === id ? read : n));
  return mockResponse(read);
});

defineMockOp("mark_all_notifications_read", () => {
  const now = new Date().toISOString();
  state = state.map((n) => (n.read_at ? n : { ...n, read_at: now }));
  return mockResponse(undefined as never);
});

// ---------- hooks ----------

export const NOTIFICATIONS_KEY = ["notifications"] as const;

/** The drawer list. `unread` filters to unread only. Polls every minute as a fallback to live updates. */
export function useNotifications(opts: { unread?: boolean; enabled?: boolean } = {}) {
  return useOp("list_notifications", { query: { unread: opts.unread || undefined, limit: 30 } }, { enabled: opts.enabled ?? true, refetchInterval: 60_000, staleTime: 20_000 });
}

/** Unread count for the bell badge (same request as the list's first page). */
export function useUnreadNotifications(): number {
  const { data } = useNotifications();
  return data?.unread_count ?? 0;
}

/** Mark one read, optimistically. */
export function useMarkNotificationRead() {
  const client = useQueryClient();
  return useOpMutation("mark_notification_read", {
    invalidate: [NOTIFICATIONS_KEY],
    onMutate: async (vars) => {
      const id = (vars.path as { notification_id: string } | undefined)?.notification_id;
      await client.cancelQueries({ queryKey: NOTIFICATIONS_KEY });
      const now = new Date().toISOString();
      client.setQueriesData<{ items: NotificationRead[]; unread_count: number; next_cursor: string | null }>({ queryKey: NOTIFICATIONS_KEY }, (old) =>
        old && old.items
          ? {
              ...old,
              items: old.items.map((n) => (n.id === id && !n.read_at ? { ...n, read_at: now } : n)),
              unread_count: Math.max(0, old.unread_count - (old.items.some((n) => n.id === id && !n.read_at) ? 1 : 0)),
            }
          : old,
      );
    },
  });
}

export function useMarkAllNotificationsRead() {
  const client = useQueryClient();
  return useOpMutation("mark_all_notifications_read", {
    invalidate: [NOTIFICATIONS_KEY],
    onMutate: async () => {
      await client.cancelQueries({ queryKey: NOTIFICATIONS_KEY });
      const now = new Date().toISOString();
      client.setQueriesData<{ items: NotificationRead[]; unread_count: number; next_cursor: string | null }>({ queryKey: NOTIFICATIONS_KEY }, (old) =>
        old && old.items ? { ...old, items: old.items.map((n) => (n.read_at ? n : { ...n, read_at: now })), unread_count: 0 } : old,
      );
    },
  });
}
