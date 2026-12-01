import { afterEach, describe, expect, it, vi } from "vitest";
import { backoffDelay, connectStream } from "@/lib/api/stream/client";
import { createSseParser } from "@/lib/api/stream/parser";
import { attentionForEvent, clearStreamRegistry, keysForEvent, registerStreamAttention, registerStreamInvalidation } from "@/lib/api/stream/registry";
import { emitMockStreamEvent, subscribeMockStream } from "@/lib/api/stream/mock";
import type { StreamEvent, StreamState } from "@/lib/api/stream/types";

afterEach(() => clearStreamRegistry());

describe("SSE parser", () => {
  it("parses named events across chunk boundaries, ignores heartbeats, keeps ids and retry", () => {
    const p = createSseParser();
    expect(p.push("retry: 3000\n\n: heartbeat\n\nid: 01\nevent: shipment.upd")).toEqual([]);
    const frames = p.push('ated\ndata: {"a":1}\n\nid: 02\ndata: line1\ndata: line2\r\n\r\n');
    expect(frames).toEqual([
      { id: "01", event: "shipment.updated", data: '{"a":1}' },
      { id: "02", event: "message", data: "line1\nline2" },
    ]);
    expect(p.retry()).toBe(3000);
    expect(p.lastId()).toBe("02");
  });
});

describe("backoff", () => {
  it("doubles up to the cap with jitter", () => {
    const mid = () => 0.5;
    expect(backoffDelay(0, 1000, 30_000, mid)).toBe(1000);
    expect(backoffDelay(3, 1000, 30_000, mid)).toBe(8000);
    expect(backoffDelay(10, 1000, 30_000, mid)).toBe(30_000);
    expect(backoffDelay(0, 1000, 30_000, () => 0)).toBe(750);
    expect(backoffDelay(0, 1000, 30_000, () => 1)).toBe(1250);
  });
});

function sseResponse(text: string, status = 200): Response {
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      c.enqueue(new TextEncoder().encode(text));
      c.close();
    },
  });
  return new Response(body, { status, headers: { "Content-Type": "text/event-stream" } });
}

describe("connectStream", () => {
  it("sends auth headers, delivers events, resumes with Last-Event-ID", async () => {
    vi.useFakeTimers();
    const calls: Record<string, string>[] = [];
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      calls.push(init?.headers as Record<string, string>);
      return calls.length === 1
        ? sseResponse('retry: 50\n\nid: e1\nevent: shipment.updated\ndata: {"id":"e1","type":"shipment.updated","subject_type":"shipment","subject_id":"s1","payload":{}}\n\n')
        : new Promise<Response>(() => {});
    }) as unknown as typeof fetch;
    const events: StreamEvent[] = [];
    const states: StreamState[] = [];
    const ids: string[] = [];
    const conn = connectStream({ url: "/api/v1/stream", headers: async () => ({ Authorization: "Bearer fake:o:s" }), onEvent: (e) => events.push(e), onState: (s) => states.push(s), onLastEventId: (id) => ids.push(id), fetchImpl });
    await vi.advanceTimersByTimeAsync(0);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ id: "e1", type: "shipment.updated", subject_id: "s1" });
    expect(calls[0].Authorization).toBe("Bearer fake:o:s");
    expect(calls[0]["Last-Event-ID"]).toBeUndefined();
    await vi.advanceTimersByTimeAsync(60); // server retry hint
    expect(calls).toHaveLength(2);
    expect(calls[1]["Last-Event-ID"]).toBe("e1");
    expect(states).toContain("open");
    expect(states).toContain("reconnecting");
    expect(ids).toEqual(["e1"]);
    conn.close();
    vi.useRealTimers();
  });

  it("backs off after failures and reports unauthorized", async () => {
    vi.useFakeTimers();
    let n = 0;
    const fetchImpl = vi.fn(async () => {
      n += 1;
      if (n === 1) throw new TypeError("network");
      return new Response(null, { status: 401 });
    }) as unknown as typeof fetch;
    const onUnauthorized = vi.fn();
    connectStream({ url: "/s", headers: async () => ({}), onEvent: () => {}, onState: () => {}, onUnauthorized, fetchImpl, baseDelayMs: 100, random: () => 0.5 });
    await vi.advanceTimersByTimeAsync(0);
    expect(n).toBe(1);
    await vi.advanceTimersByTimeAsync(100);
    expect(n).toBe(2);
    expect(onUnauthorized).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it("asks for a full refetch on stream.reset", async () => {
    vi.useFakeTimers();
    const onReset = vi.fn();
    const fetchImpl = vi.fn(async () => sseResponse('event: stream.reset\ndata: {"reason":"replay_limit"}\n\n')) as unknown as typeof fetch;
    const conn = connectStream({ url: "/s", headers: async () => ({}), onEvent: () => {}, onState: () => {}, onReset, fetchImpl });
    await vi.advanceTimersByTimeAsync(0);
    expect(onReset).toHaveBeenCalledOnce();
    conn.close();
    vi.useRealTimers();
  });
});

describe("invalidation registry", () => {
  const event = (type: string, extra: Partial<StreamEvent> = {}): StreamEvent => ({ id: "1", type, payload: {}, ...extra });

  it("refetches the subject's domain and sub-resources by default", () => {
    const keys = keysForEvent(event("shipment.updated", { subject_type: "shipment", subject_id: "s1" }));
    expect(keys).toContainEqual(["shipments"]);
    expect(keys).toContainEqual(["audit", "shipment", "s1"]);
    expect(keysForEvent(event("approval.created"))).toEqual(expect.arrayContaining([["approvals"], ["me", "nav-counts"]]));
  });

  it("adds registered rules by prefix and removes them", () => {
    const off = registerStreamInvalidation("document.", (e) => [["shipments", "detail", e.payload.shipment_id as string]]);
    expect(keysForEvent(event("document.finalized", { payload: { shipment_id: "s9" } }))).toContainEqual(["shipments", "detail", "s9"]);
    off();
    expect(keysForEvent(event("document.finalized", { payload: { shipment_id: "s9" } }))).not.toContainEqual(["shipments", "detail", "s9"]);
  });

  it("collects attention toasts", () => {
    registerStreamAttention("task.assigned", () => "A task was assigned to you");
    expect(attentionForEvent(event("task.assigned"))).toEqual([{ text: "A task was assigned to you" }]);
    expect(attentionForEvent(event("task.updated"))).toEqual([]);
  });

  it("mock emitter reaches subscribers", () => {
    const seen: string[] = [];
    const off = subscribeMockStream((e) => seen.push(e.type));
    emitMockStreamEvent({ type: "party.updated", subject_type: "party", subject_id: "p1" });
    off();
    emitMockStreamEvent({ type: "party.updated" });
    expect(seen).toEqual(["party.updated"]);
  });
});
