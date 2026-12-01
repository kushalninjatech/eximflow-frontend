import { beforeEach, describe, expect, it } from "vitest";
import { callOp, setApiMode } from "@/lib/api/core";
import { resetNotificationsMock } from "@/lib/api/notifications";

describe("notifications mock adapter", () => {
  beforeEach(() => {
    setApiMode("mock");
    resetNotificationsMock();
  });

  it("lists with an unread count and filters unread", async () => {
    const all = await callOp("list_notifications", { query: {} });
    expect(all.items.length).toBe(12);
    expect(all.unread_count).toBe(6);
    const unread = await callOp("list_notifications", { query: { unread: true } });
    expect(unread.items.every((n) => !n.read_at)).toBe(true);
  });

  it("marks one read, then all", async () => {
    const read = await callOp("mark_notification_read", { path: { notification_id: "ntf-01" } });
    expect(read.read_at).toBeTruthy();
    expect((await callOp("list_notifications", { query: {} })).unread_count).toBe(5);
    await callOp("mark_all_notifications_read");
    expect((await callOp("list_notifications", { query: {} })).unread_count).toBe(0);
  });

  it("answers 404 for an unknown notification", async () => {
    await expect(callOp("mark_notification_read", { path: { notification_id: "nope" } })).rejects.toMatchObject({ status: 404 });
  });
});
