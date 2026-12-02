import { describe, expect, it } from "vitest";
import { keysForEvent } from "@/lib/api/stream/registry";
import { subscribeMockStream } from "@/lib/api/stream/mock";
import type { StreamEvent } from "@/lib/api/stream/types";
import { etagFor } from "@/lib/api/core";
import { inboxApi, resetInboxMock } from "@/lib/api/inbox";
import { resetOperationsMock, tasksApi } from "..";
import { homeKeysForEvent, registerHomeStream } from "../stream";

const ev = (type: string, subject_type: string | null = null) => ({ id: "1", type, subject_type, subject_id: subject_type ? "x" : null, payload: {} });

describe("home live updates", () => {
  it("adds the derived views each event touches", () => {
    expect(homeKeysForEvent(ev("task.updated"))).toEqual(expect.arrayContaining([["activity"], ["tasks"], ["operations"], ["calendar"]]));
    expect(homeKeysForEvent(ev("shipment.cutoff_changed", "shipment"))).toEqual(expect.arrayContaining([["operations"], ["calendar"]]));
    expect(homeKeysForEvent(ev("inbox.thread_updated", "message_thread"))).toEqual([["activity"], ["inbox"]]);
    expect(homeKeysForEvent(ev("inbox.commitment_overdue"))).toEqual(expect.arrayContaining([["operations"]]));
    expect(homeKeysForEvent(ev("message.queued"))).toEqual(expect.arrayContaining([["messages"], ["inbox"]]));
    expect(homeKeysForEvent(ev("message_template.updated"))).toEqual(expect.arrayContaining([["message-templates"]]));
    const keys = homeKeysForEvent(ev("shipment.task_added", "shipment"));
    expect(new Set(keys.map((k) => JSON.stringify(k))).size).toBe(keys.length);
  });

  it("registers with F0's stream registry once, and unregisters", () => {
    const off = registerHomeStream();
    expect(registerHomeStream()).toBe(off);
    expect(keysForEvent(ev("interaction.logged", "party"))).toEqual(expect.arrayContaining([["interactions"], ["activity"]]));
    off();
    expect(keysForEvent(ev("interaction.logged", "party"))).not.toEqual(expect.arrayContaining([["interactions"]]));
    registerHomeStream();
  });
});

describe("mock mutations tell other screens", () => {
  it("emits the backend's event types on the mock stream", async () => {
    resetOperationsMock();
    resetInboxMock();
    const seen: StreamEvent[] = [];
    const off = subscribeMockStream((e) => seen.push(e));
    const [t] = (await tasksApi.list({ assignee: "me", open: true })).items;
    await tasksApi.update(t.id, { status: "done" }, etagFor(t.version));
    const [thread] = (await inboxApi.listThreads()).items;
    await inboxApi.updateThread(thread.id, { archived: true }, etagFor(thread.version ?? 1));
    off();
    expect(seen.map((e) => [e.type, e.subject_type])).toEqual([
      ["task.updated", "task"],
      ["inbox.thread_updated", "message_thread"],
    ]);
  });
});
