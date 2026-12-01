import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { mockNotFound, mockResponse, pickAdapter, request, type Page } from "@/lib/api/core";
import { INBOX_STATS, linkTargetsFixture, matchesFilter, threadsFixture, toRow } from "./fixtures";
import { draftReplyBody } from "./reply";
import type { InboxFilter, InboxList, LinkInput, LinkTarget, ReplyDraftResult, ThreadDetail } from "./types";

export type * from "./types";
export { TAG_TONE } from "./types";

export interface InboxApi {
  threads(filter: InboxFilter): Promise<InboxList>;
  thread(id: string): Promise<ThreadDetail>;
  /** Shipments and orders the thread can be linked to. */
  linkTargets(q: string): Promise<LinkTarget[]>;
  link(id: string, input: LinkInput): Promise<ThreadDetail>;
  /** Creates a reply draft that waits in Approvals. Nothing is sent from the Inbox. */
  replyDraft(id: string, instruction: string): Promise<ReplyDraftResult>;
  /** Security decision on a held thread. */
  markFraud(id: string): Promise<ThreadDetail>;
}

const http: InboxApi = {
  threads: (filter) => request("/inbox/threads", { query: { filter, limit: 50 } }),
  thread: (id) => request(`/inbox/threads/${encodeURIComponent(id)}`),
  linkTargets: async (q) => {
    // Candidates come from the shipments and orders lists (brief §5).
    const [ships, orders] = await Promise.all([
      request<Page<{ id: string; ref: string; customer: string; pol?: string; pod?: string }>>("/shipments", { query: { q, limit: 10 } }),
      request<Page<{ id: string; ref: string; party_name?: string; product?: string }>>("/orders", { query: { q, limit: 10 } }),
    ]);
    return [
      ...ships.items.map((s): LinkTarget => ({ kind: "shipment", id: s.id, label: s.ref, line: [s.customer, s.pol && s.pod ? `${s.pol} → ${s.pod}` : null].filter(Boolean).join(" · ") })),
      ...orders.items.map((o): LinkTarget => ({ kind: "order", id: o.id, label: o.ref, line: [o.party_name, o.product].filter(Boolean).join(" · ") })),
    ];
  },
  link: (id, input) => request(`/inbox/threads/${encodeURIComponent(id)}/link`, { method: "POST", body: input }),
  replyDraft: (id, instruction) => request(`/inbox/threads/${encodeURIComponent(id)}/reply-draft`, { method: "POST", body: { instruction } }),
  // TODO(verify): not in brief §5 yet — the security decision on a held thread.
  markFraud: (id) => request(`/inbox/threads/${encodeURIComponent(id)}/security`, { method: "POST", body: { decision: "fraud" } }),
};

/* ---------- mock: module-level state so mutations show up in the UI ---------- */

let state: ThreadDetail[] = threadsFixture();
let draftSeq = 0;

/** Test helper: restore the seeded threads. */
export function resetInboxMock() {
  state = threadsFixture();
  draftSeq = 0;
}

function find(id: string): ThreadDetail {
  return state.find((t) => t.id === id) ?? mockNotFound("Thread");
}

const mock: InboxApi = {
  threads: (filter) => mockResponse({ items: state.filter((t) => matchesFilter(t, filter)).map(toRow), next_cursor: null, stats: INBOX_STATS }),
  thread: async (id) => {
    const t = find(id);
    const res = await mockResponse(t);
    t.unread = false;
    return res;
  },
  linkTargets: (q) => {
    const needle = q.trim().toLowerCase();
    return mockResponse(linkTargetsFixture().filter((x) => !needle || `${x.label} ${x.line}`.toLowerCase().includes(needle)));
  },
  link: async (id, input) => {
    const t = find(id);
    const targetId = input.shipment_id ?? input.order_id;
    const target = linkTargetsFixture().find((x) => x.id === targetId && x.kind === (input.shipment_id ? "shipment" : "order"));
    if (!target) mockNotFound(input.shipment_id ? "Shipment" : "Order");
    t.link = { kind: target.kind, id: target.id, label: target.label, line: target.line };
    return mockResponse(t);
  },
  replyDraft: async (id, instruction) => {
    const t = find(id);
    if (t.security.status !== "clear") throw new Error("Replies are off for held messages. Verify the sender first.");
    draftSeq += 1;
    const approval_id = `apr-reply-${id.replace(/^th-/, "")}-${draftSeq}`;
    const draft = { approval_id, instruction: instruction.trim(), body: draftReplyBody(t, instruction), created_at: new Date().toISOString() };
    t.drafts = [...t.drafts, draft];
    return mockResponse({ approval_id, draft });
  },
  markFraud: async (id) => {
    const t = find(id);
    if (t.security.status === "clear") return mockResponse(t);
    t.security = { status: "fraud", flags: t.security.flags, at: new Date().toISOString() };
    t.tag = { kind: "held", label: "Fraud · blocked" };
    t.actions = [];
    return mockResponse(t);
  },
};

export const inboxApi = pickAdapter({ mock, http });

export const inboxKeys = {
  all: ["inbox"] as const,
  lists: () => [...inboxKeys.all, "threads"] as const,
  list: (filter: InboxFilter) => [...inboxKeys.lists(), filter] as const,
  thread: (id: string) => [...inboxKeys.all, "thread", id] as const,
  linkTargets: (q: string) => [...inboxKeys.all, "link-targets", q] as const,
};

export function useInboxThreads(filter: InboxFilter) {
  return useQuery({ queryKey: inboxKeys.list(filter), queryFn: () => inboxApi.threads(filter), placeholderData: (prev) => prev });
}

export function useInboxThread(id: string | null) {
  return useQuery({ queryKey: inboxKeys.thread(id ?? ""), queryFn: () => inboxApi.thread(id!), enabled: !!id });
}

export function useLinkTargets(q: string, enabled: boolean) {
  return useQuery({ queryKey: inboxKeys.linkTargets(q), queryFn: () => inboxApi.linkTargets(q), enabled, placeholderData: (prev) => prev });
}

function useThreadMutation<V>(fn: (v: V) => Promise<ThreadDetail>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (t) => {
      qc.setQueryData(inboxKeys.thread(t.id), t);
      void qc.invalidateQueries({ queryKey: inboxKeys.lists() });
    },
  });
}

export function useLinkThread() {
  return useThreadMutation(({ id, target }: { id: string; target: LinkTarget }) =>
    inboxApi.link(id, target.kind === "shipment" ? { shipment_id: target.id } : { order_id: target.id }),
  );
}

export function useMarkFraud() {
  return useThreadMutation((id: string) => inboxApi.markFraud(id));
}

export function useReplyDraft() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, instruction }: { id: string; instruction: string }) => inboxApi.replyDraft(id, instruction),
    onSuccess: (_res, { id }) => {
      void qc.invalidateQueries({ queryKey: inboxKeys.thread(id) });
      // The new draft also lands in the approvals queue (another screen's cache).
      void qc.invalidateQueries({ queryKey: ["approvals"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
    },
  });
}
