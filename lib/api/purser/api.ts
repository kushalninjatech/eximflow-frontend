/**
 * Purser data access. Everything except archive/restore is in the contract and goes through `callOp`
 * (mock mode runs `registerPurserMocks`). Answers stream on `/stream`; `ask` resolves with the stored answer.
 */
import { request } from "@/lib/api/core/http";
import { callOp } from "@/lib/api/core/ops";
import { byMode } from "@/lib/api/ai-admin/adapter";
import { conversationArchiveMock, registerPurserMocks } from "./mock";
import type { ConversationCreate, ConversationDetail, ConversationPage, ConversationRead, PurserMessagePage, PurserMessageRead } from "./types";

registerPurserMocks();

export interface PurserApi {
  conversations(query?: { cursor?: string | null; limit?: number }): Promise<ConversationPage>;
  conversation(conversationId: string): Promise<ConversationDetail>;
  messages(conversationId: string, query?: { cursor?: string | null; limit?: number }): Promise<PurserMessagePage>;
  create(body: ConversationCreate, idempotencyKey?: string): Promise<ConversationRead>;
  /** Ask a question; live frames arrive on `/stream`, the promise resolves with the stored answer. */
  ask(conversationId: string, content: string, opts?: { signal?: AbortSignal; idempotencyKey?: string }): Promise<PurserMessageRead>;
  archive(conversationId: string): Promise<ConversationRead>;
  restore(conversationId: string): Promise<ConversationRead>;
}

const contract = {
  conversations: (query: { cursor?: string | null; limit?: number } = {}) => callOp("list_conversations", { query: { cursor: query.cursor ?? undefined, limit: query.limit } }),
  conversation: (conversation_id: string) => callOp("get_conversation", { path: { conversation_id } }),
  messages: (conversation_id: string, query: { cursor?: string | null; limit?: number } = {}) =>
    callOp("list_messages", { path: { conversation_id }, query: { cursor: query.cursor ?? undefined, limit: query.limit } }),
  create: (body: ConversationCreate, idempotencyKey?: string) => callOp("create_conversation", { body, idempotencyKey }),
  ask: (conversation_id: string, content: string, opts: { signal?: AbortSignal; idempotencyKey?: string } = {}) =>
    callOp("ask", { path: { conversation_id }, body: { content }, signal: opts.signal, idempotencyKey: opts.idempotencyKey }),
};

export const httpPurser: PurserApi = {
  ...contract,
  // MOCK: POST /purser/conversations/{conversation_id}/archive not in openapi.json
  archive: (id) => request<ConversationRead>(`/purser/conversations/${encodeURIComponent(id)}/archive`, { method: "POST" }),
  // MOCK: POST /purser/conversations/{conversation_id}/restore not in openapi.json
  restore: (id) => request<ConversationRead>(`/purser/conversations/${encodeURIComponent(id)}/restore`, { method: "POST" }),
};

export const mockPurser: PurserApi = {
  ...contract,
  archive: (id) => conversationArchiveMock.archive(id),
  restore: (id) => conversationArchiveMock.restore(id),
};

export const purserApi: PurserApi = byMode({ http: httpPurser, mock: mockPurser });
