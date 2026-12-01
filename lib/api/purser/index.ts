import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockLatencyMs, mockNotFound, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { conversationsFixture, findSeed, genericAnswer } from "./fixtures";
import { replayAnswer, streamFromSse } from "./stream";
import type { AnswerBlock, Conversation, ConversationSummary, PurserEvent, PurserMessage } from "./types";

export type * from "./types";
export { SUGGESTED_PROMPTS, STARTER_PROMPTS } from "./fixtures";
export { applyEvent } from "./stream";

export interface PurserApi {
  conversations(): Promise<ConversationSummary[]>;
  conversation(id: string): Promise<Conversation>;
  createConversation(input: { title: string }): Promise<ConversationSummary>;
  /** Ask a question; the answer streams back as events and ends with `done` (or stops early on abort). */
  send(conversationId: string, text: string, signal?: AbortSignal): AsyncIterable<PurserEvent>;
  /** Approve the drafts of an actions block (the user is the approver; same as approving in Approvals). */
  approveActions(conversationId: string, approvalIds: string[]): Promise<Conversation>;
}

const http: PurserApi = {
  // TODO(verify): list/get are not in brief §5 yet; the history sidebar needs them.
  conversations: () => request("/purser/conversations"),
  conversation: (id) => request(`/purser/conversations/${encodeURIComponent(id)}`),
  createConversation: (input) => request("/purser/conversations", { method: "POST", body: input }),
  send: (id, text, signal) =>
    streamFromSse(id, () => request(`/purser/conversations/${encodeURIComponent(id)}/messages`, { method: "POST", body: { text }, signal }), signal),
  approveActions: async (id, approvalIds) => {
    for (const a of approvalIds) await request(`/approvals/${encodeURIComponent(a)}/approve`, { method: "POST", body: {} });
    return request(`/purser/conversations/${encodeURIComponent(id)}`);
  },
};

/* ---------- mock: module-level state ---------- */

let convs: Conversation[] = conversationsFixture();
let seq = 0;

export function resetPurserMock() {
  convs = conversationsFixture();
  seq = 0;
}

function findConv(id: string): Conversation {
  return convs.find((c) => c.id === id) ?? mockNotFound("Conversation");
}

const summary = (c: Conversation): ConversationSummary => ({ id: c.id, title: c.title, updated_at: c.updated_at });

/** Timing of the replayed stream. Zero latency (tests) streams instantly. */
const stepMs = mockLatencyMs > 0 ? Math.max(450, mockLatencyMs * 2.2) : 0;
const tokenMs = mockLatencyMs > 0 ? 35 : 0;

function titleFrom(text: string): string {
  const t = text.trim().replace(/\s+/g, " ");
  return t.length > 48 ? `${t.slice(0, 47)}…` : t;
}

const mock: PurserApi = {
  conversations: () => mockResponse([...convs].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).map(summary)),
  conversation: (id) => mockResponse(findConv(id)),
  createConversation: ({ title }) => {
    seq += 1;
    const c: Conversation = { id: `conv-new-${Date.now().toString(36)}-${seq}`, title: titleFrom(title) || "New conversation", updated_at: new Date().toISOString(), messages: [] };
    convs = [c, ...convs];
    return mockResponse(summary(c));
  },
  send: (id, text, signal) => mockSend(id, text, signal),
  approveActions: async (id, approvalIds) => {
    const c = findConv(id);
    const ids = new Set(approvalIds);
    for (const m of c.messages) {
      m.blocks = m.blocks?.map((b) =>
        b.type === "actions" ? { ...b, items: b.items.map((it) => (it.approval_id && ids.has(it.approval_id) ? { ...it, status: "sent" as const } : it)) } : b,
      );
    }
    return mockResponse(c);
  },
};

async function* mockSend(id: string, text: string, signal?: AbortSignal): AsyncGenerator<PurserEvent> {
  const c = findConv(id);
  const now = new Date().toISOString();
  seq += 1;
  const user: PurserMessage = { id: `msg-u-${seq}`, role: "user", text, created_at: now };
  const seed = findSeed(text);
  const answer = seed ? { steps: seed.steps, blocks: seed.blocks(now) } : genericAnswer(text);
  let partial: AnswerBlock[] = [];
  let finished = false;
  const message: PurserMessage = { id: `msg-a-${seq}`, role: "assistant", blocks: [], status: "done", created_at: now };
  try {
    await sleep0();
    for await (const ev of replayAnswer(answer, { signal, stepMs, tokenMs, onProgress: (b) => (partial = b) })) yield ev;
    if (signal?.aborted) return;
    finished = true;
    message.blocks = answer.blocks;
    c.messages = [...c.messages, user, message];
    c.updated_at = new Date().toISOString();
    yield { type: "done", user: structuredClone(user), message: structuredClone(message) };
  } finally {
    if (!finished) {
      // Stopped: the server keeps what was streamed so far.
      c.messages = [...c.messages, user, { ...message, blocks: partial, status: "stopped" }];
      c.updated_at = new Date().toISOString();
    }
  }
}

function sleep0() {
  return new Promise((r) => setTimeout(r, 0));
}

export const purserApi = pickAdapter({ mock, http });

export const purserKeys = {
  all: ["purser"] as const,
  conversations: () => [...purserKeys.all, "conversations"] as const,
  conversation: (id: string) => [...purserKeys.all, "conversation", id] as const,
};

export function usePurserConversations() {
  return useQuery({ queryKey: purserKeys.conversations(), queryFn: purserApi.conversations });
}

export function usePurserConversation(id: string | null) {
  return useQuery({ queryKey: purserKeys.conversation(id ?? ""), queryFn: () => purserApi.conversation(id!), enabled: !!id });
}

export function useApproveActions(conversationId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (approvalIds: string[]) => purserApi.approveActions(conversationId, approvalIds),
    onSuccess: (c) => {
      qc.setQueryData(purserKeys.conversation(c.id), c);
      void qc.invalidateQueries({ queryKey: ["approvals"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}
