import { apiBaseUrl } from "@/lib/api/core/config";
import type { AnswerBlock, PurserEvent, PurserMessage } from "./types";

/** Fold one streamed event into the answer so far. Tokens extend the trailing text block. */
export function applyEvent(blocks: AnswerBlock[], ev: PurserEvent): AnswerBlock[] {
  if (ev.type === "token") {
    const last = blocks.at(-1);
    if (last?.type === "text") return [...blocks.slice(0, -1), { type: "text", text: last.text + ev.text }];
    return [...blocks, { type: "text", text: ev.text }];
  }
  if (ev.type === "block") return [...blocks, ev.block];
  return blocks;
}

/** Split text into small chunks (1–2 words with their spacing) to replay as tokens. */
export function tokenize(text: string): string[] {
  const parts = text.match(/\S+\s*|\s+/g) ?? [];
  const out: string[] = [];
  for (let i = 0; i < parts.length; i += 2) out.push(parts.slice(i, i + 2).join(""));
  return out;
}

export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => {
    const t = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => {
      clearTimeout(t);
      resolve();
    }, { once: true });
  });
}

/**
 * Replay an answer as a token stream: thinking steps, then text token by token and structured blocks whole.
 * Returns early (without throwing) when `signal` aborts; `onProgress` always holds the answer so far.
 */
export async function* replayAnswer(
  answer: { steps: string[]; blocks: AnswerBlock[] },
  opts: { signal?: AbortSignal; stepMs: number; tokenMs: number; onProgress?: (blocks: AnswerBlock[]) => void },
): AsyncGenerator<PurserEvent> {
  let acc: AnswerBlock[] = [];
  const emit = (ev: PurserEvent) => {
    acc = applyEvent(acc, ev);
    opts.onProgress?.(acc);
    return ev;
  };
  for (const step of answer.steps) {
    if (opts.signal?.aborted) return;
    yield { type: "step", text: step };
    await sleep(opts.stepMs, opts.signal);
  }
  for (const block of answer.blocks) {
    if (block.type === "text") {
      // a new text block after a text block must not merge into it
      if (acc.at(-1)?.type === "text") {
        if (opts.signal?.aborted) return;
        yield emit({ type: "block", block: { type: "text", text: "" } });
      }
      for (const tok of tokenize(block.text)) {
        if (opts.signal?.aborted) return;
        yield emit({ type: "token", text: tok });
        await sleep(opts.tokenMs, opts.signal);
      }
    } else {
      if (opts.signal?.aborted) return;
      yield emit({ type: "block", block });
      await sleep(opts.tokenMs * 4, opts.signal);
    }
  }
}

/** Server frames on `GET /stream` that belong to Purser (brief §5: "Purser tokens"). */
type PurserFrame =
  | { type: "purser_step"; conversation_id: string; text: string }
  | { type: "purser_token"; conversation_id: string; text: string }
  | { type: "purser_block"; conversation_id: string; block: AnswerBlock }
  | { type: "purser_done"; conversation_id: string; user: PurserMessage; message: PurserMessage }
  | { type: "purser_error"; conversation_id: string; message: string };

export function frameToEvent(frame: { type?: string; conversation_id?: string }, conversationId: string): PurserEvent | null {
  if (frame.conversation_id !== conversationId) return null;
  const f = frame as PurserFrame;
  switch (f.type) {
    case "purser_step":
      return { type: "step", text: f.text };
    case "purser_token":
      return { type: "token", text: f.text };
    case "purser_block":
      return { type: "block", block: f.block };
    case "purser_done":
      return { type: "done", user: f.user, message: f.message };
    case "purser_error":
      return { type: "error", message: f.message };
    default:
      return null;
  }
}

/**
 * http side: open the user's SSE stream, then POST the message; yield the frames for this conversation
 * until the answer is done. Closing the EventSource on abort stops listening (the server keeps the partial).
 */
export async function* streamFromSse(conversationId: string, post: () => Promise<unknown>, signal?: AbortSignal): AsyncGenerator<PurserEvent> {
  const queue: PurserEvent[] = [];
  let wake: (() => void) | null = null;
  const push = (ev: PurserEvent) => {
    queue.push(ev);
    wake?.();
  };
  const es = new EventSource(`${apiBaseUrl}/stream`, { withCredentials: true });
  es.onmessage = (msg) => {
    try {
      const ev = frameToEvent(JSON.parse(msg.data as string) as { type?: string; conversation_id?: string }, conversationId);
      if (ev) push(ev);
    } catch {
      // ignore malformed frames and heartbeats
    }
  };
  const onAbort = () => wake?.();
  signal?.addEventListener("abort", onAbort);
  try {
    await new Promise<void>((resolve) => {
      es.onopen = () => resolve();
      setTimeout(resolve, 3000);
    });
    await post();
    while (!signal?.aborted) {
      if (queue.length === 0) {
        await new Promise<void>((r) => (wake = r));
        wake = null;
        continue;
      }
      const ev = queue.shift()!;
      yield ev;
      if (ev.type === "done" || ev.type === "error") return;
    }
  } finally {
    signal?.removeEventListener("abort", onAbort);
    es.close();
  }
}
