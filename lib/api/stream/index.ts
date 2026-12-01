"use client";

/**
 * Live updates (plan §2 "Live updates"): `GET /stream` → query invalidation + attention toasts.
 *
 *   registerStreamInvalidation("document.", (e) => [["documents"], ["shipments", "detail", e.payload.shipment_id]]);
 *   registerStreamAttention("task.assigned", (e) => "A task was assigned to you");
 *   const state = useStreamState();                      // "open" | "reconnecting" | "offline" …
 *   useStreamEvent("shipment.", (e) => flash(e.subject_id));
 *   emitMockStreamEvent({ type: "shipment.updated", subject_type: "shipment", subject_id });   // mock adapters
 */
import { useEffect, useRef, useState } from "react";
import { getApiMode } from "@/lib/api/core/config";
import { MOCK_AI_LINES } from "./mock";
import { useStreamEvent } from "./provider";
import type { StreamEvent } from "./types";

export type { StreamEvent, StreamState } from "./types";
export { registerStreamInvalidation, registerStreamAttention, keysForEvent, attentionForEvent, clearStreamRegistry } from "./registry";
export { emitMockStreamEvent, subscribeMockStream } from "./mock";
export { StreamProvider, useStreamState, useStreamEvent } from "./provider";
export { connectStream, backoffDelay } from "./client";
export { createSseParser } from "./parser";

/** Latest live "AI at work" line (operations home). Mock: cycles sample lines; http: AI run events' summaries. */
export function useAiLine(): string | null {
  const mock = getApiMode() === "mock";
  const [line, setLine] = useState<string | null>(mock ? MOCK_AI_LINES[0] : null);
  const i = useRef(0);
  useEffect(() => {
    if (!mock) return;
    const t = setInterval(() => {
      i.current = (i.current + 1) % MOCK_AI_LINES.length;
      setLine(MOCK_AI_LINES[i.current]);
    }, 4000);
    return () => clearInterval(t);
  }, [mock]);
  useStreamEvent("ai_run.", (e: StreamEvent) => {
    const text = e.payload.summary ?? e.payload.text;
    if (typeof text === "string") setLine(text);
  });
  return line;
}
