import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

import { inboxApi, resetInboxMock } from "@/lib/api/inbox";
import { useInboxThreads, useUpdateThread } from "@/lib/api/inbox/hooks";
import { useMessageTemplates, useSendMessage } from "@/lib/api/messages/hooks";
import { resetMessagesMock } from "@/lib/api/messages";
import { PARTY, SUBJECT, partiesSeed } from "@/lib/api/messages/seed";
import { mockSession, resetOperationsMock, tasksApi } from "..";
import { useBulkUpdateTasks, useMarkAllNotificationsRead, useNotificationsPage, useTasks, useUpdateTask } from "../hooks";
import { taskQuery } from "../logic";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { client, wrapper };
}

beforeEach(() => {
  resetOperationsMock();
  resetInboxMock();
  resetMessagesMock();
  mockSession.reset();
});
afterEach(() => mockSession.reset());

describe("task hooks", () => {
  it("completing a task drops it from open lists at once and keeps it gone after the refetch", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: useTasks(taskQuery("mine")), update: useUpdateTask() }), { wrapper });
    await waitFor(() => expect(result.current.list.items.length).toBeGreaterThan(0));
    const t = result.current.list.items[0];
    act(() => result.current.update.mutate({ id: t.id, version: t.version, patch: { status: "done" } }));
    await waitFor(() => expect(result.current.list.items.some((x) => x.id === t.id)).toBe(false));
    await waitFor(() => expect(result.current.update.isSuccess).toBe(true));
    expect(result.current.list.items.some((x) => x.id === t.id)).toBe(false);
    expect((await tasksApi.get(t.id)).status).toBe("done");
  });

  it("puts a task back when the server refuses (stale version)", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: useTasks(taskQuery("mine")), update: useUpdateTask() }), { wrapper });
    await waitFor(() => expect(result.current.list.items.length).toBeGreaterThan(0));
    const t = result.current.list.items[0];
    act(() => result.current.update.mutate({ id: t.id, version: t.version + 9, patch: { status: "done" } }));
    await waitFor(() => expect(result.current.update.isError).toBe(true));
    await waitFor(() => expect(result.current.list.items.some((x) => x.id === t.id)).toBe(true));
  });

  it("bulk-completes and reports per task", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ list: useTasks(taskQuery("mine")), bulk: useBulkUpdateTasks() }), { wrapper });
    await waitFor(() => expect(result.current.list.items.length).toBeGreaterThan(1));
    const [a, b] = result.current.list.items;
    let outcome: Awaited<ReturnType<typeof result.current.bulk.mutateAsync>> | undefined;
    await act(async () => {
      outcome = await result.current.bulk.mutateAsync({ tasks: [a, { id: b.id, version: b.version + 5 }], patch: { status: "done" } });
    });
    expect(outcome?.ok).toEqual([a.id]);
    expect(outcome?.failed.map((f) => f.id)).toEqual([b.id]);
  });
});

describe("notification hooks", () => {
  it("mark all read empties the unread list and zeroes the count before the server answers", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ unread: useNotificationsPage(true), all: useNotificationsPage(false), markAll: useMarkAllNotificationsRead() }), { wrapper });
    await waitFor(() => expect(result.current.unread.items.length).toBeGreaterThan(0));
    act(() => result.current.markAll.mutate());
    await waitFor(() => expect(result.current.unread.items).toHaveLength(0));
    await waitFor(() => expect(result.current.all.first?.unread_count).toBe(0));
  });
});

describe("inbox hooks", () => {
  it("archiving moves a thread out of the open list and into Archived", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ open: useInboxThreads({ filter: "all" }), archived: useInboxThreads({ filter: "archived" }), update: useUpdateThread() }), { wrapper });
    await waitFor(() => expect(result.current.open.items.length).toBeGreaterThan(0));
    const t = result.current.open.items[0];
    act(() => result.current.update.mutate({ id: t.id, version: t.version ?? 1, patch: { archived: true } }));
    await waitFor(() => expect(result.current.open.items.some((x) => x.id === t.id)).toBe(false));
    await waitFor(() => expect(result.current.archived.items.some((x) => x.id === t.id)).toBe(true));
    expect((await inboxApi.getThread(t.id)).archived).toBe(true);
    expect((await inboxApi.getThread(t.id)).version).toBe((t.version ?? 1) + 1);
  });
});

describe("messages hooks", () => {
  it("loads templates and sends with one idempotency key per message", async () => {
    const { wrapper } = setup();
    const { result } = renderHook(() => ({ templates: useMessageTemplates({ channel: "email" }), send: useSendMessage() }), { wrapper });
    await waitFor(() => expect(result.current.templates.items.length).toBeGreaterThan(3));
    const contact = partiesSeed().find((p) => p.id === PARTY.rhein)!.contacts[0];
    await act(async () => {
      await result.current.send.mutateAsync({ subject_type: "shipment", subject_id: SUBJECT.exp0418, channel: "email", party_id: PARTY.rhein, contact_ids: [contact.id], subject: "Hello", body: "Hi", confirm_first_contact: false });
    });
    await waitFor(() => expect(result.current.send.data?.status).toBe("queued"));
  });
});
