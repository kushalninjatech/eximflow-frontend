/**
 * Voice notes (backend ADR 0210 §7, feature `voice_notes`, wave AG3). Not in openapi.json yet: every shape
 * below is written from the ADR and marked; replace with `Schema<…>` once the backend publishes them.
 * // MOCK: /voice-notes* not in openapi.json
 */

export type VoiceNoteOrigin = "web" | "app" | "owner_whatsapp" | "party_whatsapp" | "call";
export type VoiceNoteStatus = "uploaded" | "transcribing" | "transcribed" | "reviewed" | "failed";
export type ProposalKind = "task" | "memory" | "record_note" | "reply_draft";
export type ProposalStatus = "proposed" | "accepted" | "rejected";

export interface RecordRef {
  type: string;
  id: string;
  label: string;
}

export interface TranscriptSegment {
  start_ms: number;
  end_ms: number;
  text: string;
}

export interface Transcript {
  text: string;
  segments: TranscriptSegment[];
  /** 0..1, from the speech-to-text provider. */
  confidence: number;
  /** A person typed or corrected it (the manual twin). */
  edited_by_person: boolean;
  /** English rendering when the note isn't in the workspace language. */
  translated_text: string | null;
}

/** Something the AI read in the note, waiting for a person: never applied on its own. */
export interface VoiceProposal {
  id: string;
  kind: ProposalKind;
  text: string;
  due_at: string | null;
  subject: RecordRef | null;
  assignee: { id: string; name: string } | null;
  confidence: number;
  /** The span of the recording it came from. */
  evidence: { start_ms: number; end_ms: number; quote: string };
  status: ProposalStatus;
  /** What accepting made: a task, an approval (memories and replies wait in Approvals), or a comment. */
  result: RecordRef | null;
  decided_at: string | null;
  reject_reason: string | null;
}

export interface VoiceNote {
  id: string;
  version: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
  origin: VoiceNoteOrigin;
  /** Who recorded it (a member) — or, for party_whatsapp, the party it came from. */
  recorded_by: { id: string; name: string } | null;
  party: { id: string; name: string; country: string } | null;
  /** BCP 47, as detected ("hi-IN", "ar-AE", "es-MX"). */
  language: string;
  /** Seconds, one decimal, as a string. */
  duration_seconds: string;
  size_bytes: number;
  mime_type: string;
  /** Short-lived link to the audio. */
  audio_url: string;
  status: VoiceNoteStatus;
  failure_reason: string | null;
  transcript: Transcript | null;
  /** The record the note is about, when known. */
  subject: RecordRef | null;
  proposals: VoiceProposal[];
  /** From a party: untrusted content, it goes through the inbox like any message and proposes nothing here. */
  untrusted: boolean;
  /** Minutes on the `voice_minutes` meter (0.1 precision), once transcribed. */
  billed_minutes: string | null;
}

export interface VoiceNotePage {
  items: VoiceNote[];
  next_cursor: string | null;
}

export interface VoiceNoteQuery {
  q?: string | null;
  origin?: VoiceNoteOrigin | null;
  status?: VoiceNoteStatus | null;
  include_archived?: boolean;
  cursor?: string | null;
  limit?: number;
}

export interface VoiceNoteUpload {
  file: Blob;
  file_name: string;
  duration_seconds: string;
  language?: string | null;
  subject?: RecordRef | null;
}

export interface TranscriptUpdate {
  text: string;
}

export interface ProposalAccept {
  /** Edited text, when the person changed it before accepting. */
  text?: string;
  due_at?: string | null;
  assignee_id?: string | null;
}
