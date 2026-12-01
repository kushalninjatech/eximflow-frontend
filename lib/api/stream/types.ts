/** One live event, as `GET /stream` sends it (backend StreamMessage minus tenant_id). */
export interface StreamEvent {
  id: string;
  /** Dotted event type: "shipment.updated", "approval.created", "document.finalized"… */
  type: string;
  subject_type?: string | null;
  subject_id?: string | null;
  actor_type?: string | null;
  actor_id?: string | null;
  created_at?: string;
  payload: Record<string, unknown>;
}

export type StreamState = "idle" | "connecting" | "open" | "reconnecting" | "offline";
