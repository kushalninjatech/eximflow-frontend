/**
 * Voice notes: recordings from owners and staff (web, app, WhatsApp, calls) become transcripts and suggestions
 * (tasks, facts to confirm, notes, reply drafts) that a person accepts or rejects. Notes from parties are untrusted
 * and go through the inbox. With `voice_notes` off, a person listens and types the note (manual twin).
 */
export type * from "./types";
export * from "./logic";
export { voiceNotesApi, httpVoiceNotes, mockVoiceNotes, type VoiceNotesApi } from "./api";
export * from "./hooks";
export { resetVoiceNotesMock, completeMockTask } from "./mock";
