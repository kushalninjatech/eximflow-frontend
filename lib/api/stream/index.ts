"use client";

import { useEffect, useRef, useState } from "react";
import { apiBaseUrl, apiMode } from "@/lib/api/core/config";

/** Event kinds on `GET /v1/stream` (brief §5). */
export type StreamEvent =
  | { type: "ai_line"; text: string }
  | { type: "activity"; text: string; at: string }
  | { type: "approvals_changed"; pending: number }
  | { type: "shipment_updated"; shipment_id: string };

type Listener = (e: StreamEvent) => void;

const MOCK_AI_LINES = [
  "Reading booking confirmation from CMA CGM for EXP-0421…",
  "Cross-checking BL draft v3 against invoice and packing list…",
  "Classifying 6 new emails from forwarders and suppliers…",
  "Drafting buyer update for EXP-0397 (vessel departed)…",
];

function subscribeMock(listener: Listener): () => void {
  let i = 0;
  listener({ type: "ai_line", text: MOCK_AI_LINES[0] });
  const t = setInterval(() => {
    i = (i + 1) % MOCK_AI_LINES.length;
    listener({ type: "ai_line", text: MOCK_AI_LINES[i] });
  }, 4000);
  return () => clearInterval(t);
}

function subscribeHttp(listener: Listener): () => void {
  // EventSource resumes with Last-Event-ID automatically on reconnect.
  const es = new EventSource(`${apiBaseUrl}/stream`, { withCredentials: true });
  es.onmessage = (msg) => {
    try {
      listener(JSON.parse(msg.data) as StreamEvent);
    } catch {
      // ignore malformed frames
    }
  };
  return () => es.close();
}

export function subscribe(listener: Listener): () => void {
  return apiMode === "http" ? subscribeHttp(listener) : subscribeMock(listener);
}

/** Latest live "AI at work" line. */
export function useAiLine(): string | null {
  const [line, setLine] = useState<string | null>(null);
  const ref = useRef(setLine);
  useEffect(() => subscribe((e) => e.type === "ai_line" && ref.current(e.text)), []);
  return line;
}
