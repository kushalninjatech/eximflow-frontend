/**
 * Live connection to `GET /stream` (backend ADR 0028): fetch + SSE parser so the bearer and workspace headers go
 * along; resumes with `Last-Event-ID` so nothing committed while away is lost; reconnects with exponential
 * backoff and jitter; pauses while the browser is offline. The server closes each connection after ~5 minutes —
 * that's a normal, immediate reconnect, not a failure.
 */
import { createSseParser } from "./parser";
import type { StreamEvent, StreamState } from "./types";

export interface ConnectOptions {
  url: string;
  /** Headers per attempt (fresh token each time). Return null to stop (signed out). */
  headers: () => Promise<Record<string, string> | null>;
  lastEventId?: string | null;
  onEvent: (event: StreamEvent) => void;
  onState: (state: StreamState) => void;
  /** The server couldn't replay everything missed (`stream.reset`): refetch all data. */
  onReset?: () => void;
  /** 401: the session ended. */
  onUnauthorized?: () => void;
  onLastEventId?: (id: string) => void;
  fetchImpl?: typeof fetch;
  baseDelayMs?: number;
  maxDelayMs?: number;
  random?: () => number;
}

export interface StreamConnection {
  close(): void;
  /** Reconnect now (e.g. after the browser comes back online). */
  retryNow(): void;
}

/** Delay before reconnect attempt `n` (0-based): base·2ⁿ capped at max, with ±25% jitter. */
export function backoffDelay(attempt: number, base = 1000, max = 30_000, random: () => number = Math.random): number {
  const raw = Math.min(max, base * 2 ** attempt);
  return Math.round(raw * (0.75 + random() * 0.5));
}

export function connectStream(o: ConnectOptions): StreamConnection {
  const doFetch = o.fetchImpl ?? fetch.bind(globalThis);
  let closed = false;
  let attempt = 0;
  let lastId = o.lastEventId ?? null;
  let serverRetry: number | null = null;
  let controller: AbortController | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const isOffline = () => typeof navigator !== "undefined" && navigator.onLine === false;

  function schedule(delay: number) {
    if (closed) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(run, delay);
  }

  async function run() {
    timer = null;
    if (closed) return;
    if (isOffline()) {
      o.onState("offline");
      return; // retryNow() on "online"
    }
    o.onState(attempt === 0 && !lastId ? "connecting" : "reconnecting");
    const headers = await o.headers();
    if (!headers || closed) {
      o.onState("idle");
      return;
    }
    controller = new AbortController();
    try {
      const res = await doFetch(o.url, {
        headers: { Accept: "text/event-stream", ...headers, ...(lastId ? { "Last-Event-ID": lastId } : {}) },
        signal: controller.signal,
        cache: "no-store",
      });
      if (res.status === 401) {
        o.onUnauthorized?.();
        o.onState("idle");
        return;
      }
      if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
      o.onState("open");
      attempt = 0;
      const parser = createSseParser();
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        for (const frame of parser.push(decoder.decode(value, { stream: true }))) {
          if (frame.id) {
            lastId = frame.id;
            o.onLastEventId?.(frame.id);
          }
          if (frame.event === "stream.reset") {
            o.onReset?.();
            continue;
          }
          try {
            const data = JSON.parse(frame.data) as Partial<StreamEvent>;
            o.onEvent({ payload: {}, ...data, id: String(data.id ?? frame.id ?? ""), type: String(data.type ?? frame.event) } as StreamEvent);
          } catch {
            /* malformed frame: skip */
          }
        }
        serverRetry = parser.retry() ?? serverRetry;
      }
      // Server ended the connection normally (max duration): reconnect after its retry hint.
      schedule(serverRetry ?? 1000);
    } catch (err) {
      if (closed || (err instanceof DOMException && err.name === "AbortError")) return;
      o.onState(isOffline() ? "offline" : "reconnecting");
      schedule(backoffDelay(attempt++, o.baseDelayMs ?? serverRetry ?? 1000, o.maxDelayMs, o.random));
    }
  }

  void run();

  return {
    close() {
      closed = true;
      if (timer) clearTimeout(timer);
      controller?.abort();
      o.onState("idle");
    },
    retryNow() {
      if (closed) return;
      controller?.abort();
      attempt = 0;
      schedule(0);
    },
  };
}
