/**
 * Mock live updates: an in-memory bus. Mock adapters (and tests, and the dev catalogue) emit events after a
 * mutation so other open screens refresh exactly as they would from the real stream:
 *
 *   emitMockStreamEvent({ type: "shipment.updated", subject_type: "shipment", subject_id: id });
 */
import type { StreamEvent } from "./types";

type Listener = (e: StreamEvent) => void;
const listeners = new Set<Listener>();
let seq = 0;

export function subscribeMockStream(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function emitMockStreamEvent(e: Omit<StreamEvent, "id" | "payload"> & Partial<Pick<StreamEvent, "id" | "payload">>): StreamEvent {
  seq += 1;
  const event: StreamEvent = { id: e.id ?? `mock-${seq}`, created_at: new Date().toISOString(), payload: {}, ...e } as StreamEvent;
  for (const fn of listeners) fn(event);
  return event;
}

/** "AI at work" lines the operations home cycles through in mock mode. */
export const MOCK_AI_LINES = [
  "Reading booking confirmation from CMA CGM for EXP-0421…",
  "Cross-checking BL draft v3 against invoice and packing list…",
  "Classifying 6 new emails from forwarders and suppliers…",
  "Drafting buyer update for EXP-0397 (vessel departed)…",
];
