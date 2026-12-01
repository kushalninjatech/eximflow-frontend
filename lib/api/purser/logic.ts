/**
 * Pure Purser logic (no React, no I/O): citation markers → record chips, stored messages → view models, drafts
 * from tool calls, the live answer reducer for `/stream` frames, suggested prompts per page, and question checks.
 */
import { subjectHref } from "@/components/shell/subject-links";
import type { StreamEvent } from "@/lib/api/stream/types";
import type {
  CitationRead,
  ContentSegment,
  ConversationRead,
  DraftTool,
  DraftView,
  LiveAnswer,
  MessageView,
  PromptContext,
  PurserCompletedPayload,
  PurserDeltaPayload,
  PurserMessageRead,
  PurserToolPayload,
  SuggestedPrompt,
  ToolCall,
  ToolStatus,
} from "./types";

/* ------------------------------------------------------------------ citations */

/** `[[type:uuid]]`, exactly as the backend validates it (app/ai/purser/citations.py). */
export const CITATION_MARKER = /\[\[\s*([a-z_]{1,32})\s*:\s*([0-9a-fA-F-]{36})\s*\]\]/g;
/** What the backend leaves where it removed a citation it could not verify. */
export const UNVERIFIED_TEXT = "(unverified reference)";

const EXTRA_ROUTES: Record<string, (id: string) => string> = {
  memory: (id) => `/automations?memory=${encodeURIComponent(id)}`,
  purser_conversation: (id) => `/purser?c=${encodeURIComponent(id)}`,
  skill: (id) => `/settings/ai/skills/${encodeURIComponent(id)}`,
};

/** Where a cited record opens (record pages own their routes; see components/shell/subject-links). */
export function citationHref(type: string, id: string): string | null {
  return subjectHref(type, id) ?? EXTRA_ROUTES[type]?.(id) ?? null;
}

/**
 * Split an answer into text and record chips. A marker becomes a chip only when the message's `citations`
 * hold that record (the backend keeps only records a tool returned); anything else is dropped, never shown as
 * an id. "(unverified reference)" becomes its own segment so the UI can show it quietly.
 */
export function parseContent(content: string, citations: readonly CitationRead[]): ContentSegment[] {
  const known = new Map(citations.map((c) => [`${c.type}:${c.id.toLowerCase()}`, c]));
  const out: ContentSegment[] = [];
  const pushText = (text: string) => {
    if (!text) return;
    const parts = text.split(UNVERIFIED_TEXT);
    parts.forEach((part, i) => {
      if (part) {
        const last = out.at(-1);
        if (last?.kind === "text") last.text += part;
        else out.push({ kind: "text", text: part });
      }
      if (i < parts.length - 1) out.push({ kind: "unverified", text: UNVERIFIED_TEXT });
    });
  };
  let at = 0;
  for (const m of content.matchAll(CITATION_MARKER)) {
    pushText(content.slice(at, m.index));
    at = (m.index ?? 0) + m[0].length;
    const c = known.get(`${m[1]}:${m[2].toLowerCase()}`);
    if (c) out.push({ kind: "citation", type: c.type, id: c.id, label: c.label, href: citationHref(c.type, c.id) });
  }
  pushText(content.slice(at));
  return out;
}

/** Plain text of an answer (markers replaced by their labels): copy to clipboard, search, titles. */
export function plainText(content: string, citations: readonly CitationRead[]): string {
  return parseContent(content, citations)
    .map((s) => (s.kind === "citation" ? s.label : s.text))
    .join("")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/* ------------------------------------------------------------------ tool calls and drafts */

export const DRAFT_TOOLS: readonly DraftTool[] = ["draft_message", "draft_document", "draft_quotation", "propose_rule", "propose_memory"];
const READ_ONLY_STATUSES: readonly ToolStatus[] = ["denied", "error", "not_available", "blocked_untrusted"];

const KIND_OF: Record<DraftTool, DraftView["kind"]> = {
  draft_message: "message",
  draft_document: "document",
  draft_quotation: "quotation",
  propose_rule: "rule",
  propose_memory: "memory",
};

export function isDraftTool(name: string): name is DraftTool {
  return (DRAFT_TOOLS as readonly string[]).includes(name);
}

const TOOL_STATUSES: readonly ToolStatus[] = ["running", "ok", "not_available", "denied", "error", "blocked_untrusted"];

/** `tool_calls` are loosely typed in the contract (`{[k]: unknown}`); read them defensively. */
export function toToolCalls(raw: readonly Record<string, unknown>[]): ToolCall[] {
  return raw.map((r, i) => {
    const status = typeof r.status === "string" && (TOOL_STATUSES as readonly string[]).includes(r.status) ? (r.status as ToolStatus) : "error";
    const records = Array.isArray(r.records)
      ? (r.records as unknown[]).filter((x): x is CitationRead => !!x && typeof x === "object" && typeof (x as CitationRead).id === "string" && typeof (x as CitationRead).type === "string").map((x) => ({ type: x.type, id: x.id, label: String(x.label ?? "") }))
      : [];
    return {
      id: typeof r.id === "string" ? r.id : `call_${i}`,
      name: typeof r.name === "string" ? r.name : "unknown",
      arguments: r.arguments && typeof r.arguments === "object" ? (r.arguments as Record<string, unknown>) : {},
      status,
      records,
      message: typeof r.message === "string" ? r.message : null,
    };
  });
}

const WAITING_PREFIXES = ["Drafted and waiting in Approvals: ", "Suggested rule waiting in Approvals: ", "Suggested for your team to confirm: "];

function draftSummary(call: ToolCall): string {
  if (call.message) {
    for (const p of WAITING_PREFIXES) if (call.message.startsWith(p)) return call.message.slice(p.length);
  }
  const a = call.arguments;
  for (const k of ["summary", "subject", "title", "text", "kind"]) if (typeof a[k] === "string" && a[k]) return a[k] as string;
  return call.message ?? "";
}

/**
 * The drafts an answer made, in order. Each successful draft tool is paired with the next approval id the answer
 * carries (the backend proposes one approval per draft, in call order). Quotations and documents that came back
 * as a draft record open as that record's form; everything else opens in Approvals.
 */
export function draftsOf(message: Pick<PurserMessageRead, "tool_calls" | "approval_ids">): DraftView[] {
  const calls = toToolCalls(message.tool_calls).filter((c) => isDraftTool(c.name));
  const approvals = [...message.approval_ids];
  return calls.map((call) => {
    const tool = call.name as DraftTool;
    const failed = READ_ONLY_STATUSES.includes(call.status) || call.status === "running";
    const fromRecords = call.records.find((r) => r.type === "approval")?.id ?? null;
    let approvalId: string | null = null;
    if (!failed && fromRecords) {
      const i = approvals.indexOf(fromRecords);
      if (i >= 0) approvals.splice(i, 1);
      approvalId = fromRecords;
    } else if (!failed) {
      approvalId = approvals.shift() ?? null;
    }
    const formRecord = tool === "draft_quotation" || tool === "draft_document" ? call.records.find((r) => r.type === "quotation" || r.type === "document") : undefined;
    const formHref = formRecord ? citationHref(formRecord.type, formRecord.id) : null;
    const opens: DraftView["opens"] = formHref ? "form" : "approval";
    const href = formHref ?? (approvalId ? `/approvals?id=${encodeURIComponent(approvalId)}` : "/approvals");
    return { approvalId, tool, kind: KIND_OF[tool], summary: draftSummary(call), opens, href, failed };
  });
}

/* ------------------------------------------------------------------ messages */

/** Catalogue key for a stopped or failed answer (`purser.stopped.<key>`), null when it completed. */
export function stopKey(m: Pick<PurserMessageRead, "status" | "stop_reason">): string | null {
  if (m.status === "complete") return null;
  if (m.stop_reason) return `stopped.${m.stop_reason}`;
  return m.status === "failed" ? "stopped.failed" : "stopped.byYou";
}

export function toMessageView(m: PurserMessageRead): MessageView {
  const citations = m.citations.map((c) => ({ ...c, href: citationHref(c.type, c.id) }));
  return {
    id: m.id,
    role: m.role,
    seq: m.seq,
    createdAt: m.created_at,
    segments: m.role === "user" ? [{ kind: "text", text: m.content }] : parseContent(m.content, m.citations),
    citations,
    drafts: m.role === "assistant" ? draftsOf(m) : [],
    tools: toToolCalls(m.tool_calls),
    status: m.status,
    stopKey: m.role === "assistant" ? stopKey(m) : null,
    readUntrusted: m.read_untrusted,
    memoryIds: m.memory_ids,
  };
}

/** Messages in thread order (by `seq`), de-duplicated by id: pages and optimistic rows merge safely. */
export function mergeMessages(...lists: readonly (readonly PurserMessageRead[])[]): PurserMessageRead[] {
  const byId = new Map<string, PurserMessageRead>();
  for (const list of lists) for (const m of list) byId.set(m.id, m);
  return [...byId.values()].sort((a, b) => a.seq - b.seq || Date.parse(a.created_at) - Date.parse(b.created_at));
}

/* ------------------------------------------------------------------ live answers */

export function emptyLiveAnswer(conversationId: string): LiveAnswer {
  return { conversationId, messageId: null, chunks: {}, text: "", tools: [], done: false };
}

function joinChunks(chunks: Record<number, string>): string {
  return Object.keys(chunks)
    .map(Number)
    .sort((a, b) => a - b)
    .map((k) => chunks[k])
    .join("");
}

/**
 * Fold one `/stream` event into the answer being written. Frames for other conversations, or for an earlier
 * answer once this one has an id, are ignored; repeated deltas (a reconnect replays) are idempotent by `seq`.
 */
export function applyStreamEvent(state: LiveAnswer, e: StreamEvent): LiveAnswer {
  if (e.subject_id && e.subject_id !== state.conversationId) return state;
  const p = e.payload as Partial<Omit<PurserDeltaPayload, "seq"> & Omit<PurserToolPayload, "status"> & Omit<PurserCompletedPayload, "status">> & { seq?: number; status?: string };
  if (state.messageId && p.message_id && p.message_id !== state.messageId) return state;
  const messageId = state.messageId ?? (typeof p.message_id === "string" ? p.message_id : null);
  if (e.type === "purser.delta" && typeof p.text === "string" && typeof p.seq === "number") {
    if (state.chunks[p.seq] === p.text) return state.messageId ? state : { ...state, messageId };
    const chunks = { ...state.chunks, [p.seq]: p.text };
    return { ...state, messageId, chunks, text: joinChunks(chunks) };
  }
  if (e.type === "purser.tool" && typeof p.call_id === "string") {
    const status = (TOOL_STATUSES as readonly string[]).includes(p.status ?? "") ? (p.status as ToolStatus) : "error";
    const existing = state.tools.find((t) => t.callId === p.call_id);
    const tools = existing
      ? state.tools.map((t) => (t.callId === p.call_id ? { ...t, status, label: p.label ?? t.label } : t))
      : [...state.tools, { callId: p.call_id, name: String(p.name ?? ""), status, label: p.label ?? null }];
    return { ...state, messageId, tools };
  }
  if (e.type === "purser.message.completed") return { ...state, messageId, done: true };
  return state;
}

/** The step line under a streaming answer: the running tool's label ("Looking up cut-offs"), else null. */
export function liveStepLabel(state: LiveAnswer): string | null {
  const running = [...state.tools].reverse().find((t) => t.status === "running");
  return running?.label ?? null;
}

/* ------------------------------------------------------------------ questions and conversations */

export const MAX_QUESTION_LENGTH = 4000;
export const MAX_TITLE_LENGTH = 200;

/** Why a question can't be sent (catalogue key `purser.composer.<key>`), or null. */
export function validateQuestion(text: string): "empty" | "tooLong" | null {
  const t = text.trim();
  if (!t) return "empty";
  if (t.length > MAX_QUESTION_LENGTH) return "tooLong";
  return null;
}

/** The title the backend gives a new conversation: the first question, whitespace collapsed, ≤ 200 chars. */
export function titleFromQuestion(text: string): string {
  return text.split(/\s+/).filter(Boolean).join(" ").slice(0, MAX_TITLE_LENGTH);
}

/** Conversations whose title holds every word of `q` (case-insensitive); all when `q` is blank. */
export function filterConversations<T extends Pick<ConversationRead, "title">>(items: readonly T[], q: string): T[] {
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [...items];
  return items.filter((c) => {
    const title = (c.title ?? "").toLowerCase();
    return words.every((w) => title.includes(w));
  });
}

export type RecencyGroup = "today" | "yesterday" | "week" | "older";

/** History groups for the sidebar, newest first, by the last message (or creation) time in local days. */
export function groupByRecency<T extends Pick<ConversationRead, "last_message_at" | "created_at">>(items: readonly T[], now: Date = new Date()): { group: RecencyGroup; items: T[] }[] {
  const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = startOfDay(now);
  const DAY = 86_400_000;
  const when = (c: T) => Date.parse(c.last_message_at ?? c.created_at);
  const sorted = [...items].sort((a, b) => when(b) - when(a));
  const order: RecencyGroup[] = ["today", "yesterday", "week", "older"];
  const groups = new Map<RecencyGroup, T[]>();
  for (const c of sorted) {
    const t = when(c);
    const g: RecencyGroup = t >= today ? "today" : t >= today - DAY ? "yesterday" : t >= today - 6 * DAY ? "week" : "older";
    groups.set(g, [...(groups.get(g) ?? []), c]);
  }
  return order.filter((g) => groups.has(g)).map((group) => ({ group, items: groups.get(group)! }));
}

/* ------------------------------------------------------------------ suggested prompts */

interface PromptRule {
  /** Route prefix ("/shipments/") — the longest match wins. "*" is the fallback. */
  prefix: string;
  /** Only on a record page (`/shipments/<id>`), with the record's reference as `{ref}`. */
  record?: boolean;
  prompts: { key: string; permission?: string }[];
}

const PROMPT_RULES: PromptRule[] = [
  { prefix: "/", prompts: [{ key: "missVessel" }, { key: "waitingOnUs" }, { key: "thisWeek" }] },
  { prefix: "/purser", prompts: [{ key: "missVessel" }, { key: "waitingOnUs" }, { key: "overdue", permission: "finance:read" }, { key: "docsPending" }, { key: "thisWeek" }] },
  { prefix: "/shipments", prompts: [{ key: "missVessel" }, { key: "docsPending" }, { key: "etaSlips" }] },
  { prefix: "/shipments/", record: true, prompts: [{ key: "shipmentStatus" }, { key: "shipmentBlockers" }, { key: "draftBuyerUpdate", permission: "trade:write" }] },
  { prefix: "/sales", prompts: [{ key: "openQuotes" }, { key: "repeatBuyers" }, { key: "draftQuotation", permission: "trade:write" }] },
  { prefix: "/sales/quotations/", record: true, prompts: [{ key: "quoteMargin", permission: "finance:read" }, { key: "quoteFollowUp", permission: "trade:write" }] },
  { prefix: "/parties/", record: true, prompts: [{ key: "partySummary" }, { key: "partyOpenWork" }, { key: "partyPaysLate", permission: "finance:read" }] },
  { prefix: "/payments", prompts: [{ key: "overdue", permission: "finance:read" }, { key: "cashThisMonth", permission: "finance:read" }, { key: "draftReminder", permission: "trade:write" }] },
  { prefix: "/documents", prompts: [{ key: "docsPending" }, { key: "discrepancies" }] },
  { prefix: "/inbox", prompts: [{ key: "unanswered" }, { key: "promisesDue" }] },
  { prefix: "/letters-of-credit", prompts: [{ key: "lcExpiring" }, { key: "lcDiscrepancies" }] },
  { prefix: "/customs", prompts: [{ key: "customsPending" }] },
  { prefix: "/approvals", prompts: [{ key: "approvalsRisky" }, { key: "waitingOnUs" }] },
  { prefix: "/reports", prompts: [{ key: "topBuyers", permission: "finance:read" }, { key: "lateShipments" }] },
  { prefix: "*", prompts: [{ key: "waitingOnUs" }, { key: "thisWeek" }] },
];

function isRecordPath(pathname: string, prefix: string): boolean {
  if (!pathname.startsWith(prefix)) return false;
  const rest = pathname.slice(prefix.length).split("/").filter(Boolean);
  return rest.length >= 1 && rest[0] !== "new";
}

/**
 * Up to `limit` prompts for the page the person is on ("What could miss the vessel?" on Shipments). Record pages
 * get record prompts with `{ref}` when the reference is known; prompts the role can't use are left out.
 */
export function suggestedPrompts(ctx: PromptContext, limit = 3): SuggestedPrompt[] {
  const path = ctx.pathname.split("?")[0].replace(/\/+$/, "") || "/";
  const perms = new Set(ctx.permissions);
  const candidates = PROMPT_RULES.filter((r) => {
    if (r.prefix === "*") return false;
    if (r.record) return !!ctx.recordRef && isRecordPath(path, r.prefix);
    if (r.prefix === "/") return path === "/";
    return path === r.prefix || path.startsWith(`${r.prefix}/`);
  }).sort((a, b) => Number(!!b.record) - Number(!!a.record) || b.prefix.length - a.prefix.length);
  const rule = candidates[0] ?? PROMPT_RULES.find((r) => r.prefix === "*")!;
  const out: SuggestedPrompt[] = [];
  for (const p of rule.prompts) {
    if (p.permission && !perms.has(p.permission)) continue;
    out.push(rule.record && ctx.recordRef ? { key: p.key, values: { ref: ctx.recordRef } } : { key: p.key });
    if (out.length >= limit) break;
  }
  return out;
}

/** Every prompt key the rules can produce (the catalogue test checks each has English copy). */
export function allPromptKeys(): string[] {
  return [...new Set(PROMPT_RULES.flatMap((r) => r.prompts.map((p) => p.key)))];
}
