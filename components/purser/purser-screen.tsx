"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyEvent,
  purserApi,
  purserKeys,
  STARTER_PROMPTS,
  SUGGESTED_PROMPTS,
  usePurserConversation,
  usePurserConversations,
  usePurserSearch,
  type AnswerBlock,
  type Conversation,
  type PurserMessage,
} from "@/lib/api/purser/legacy";
import { errorMessage } from "@/lib/api/core/errors";
import { Button } from "@/components/ui/button";
import { IconMenu, IconPlus } from "@/components/ui/icons";
import { AiMark, ErrorState, Skeleton } from "@/components/ui/primitives";
import { Sheet } from "@/components/ui/overlay";
import { Answer, UserBubble } from "./answer";
import { Composer } from "./composer";
import { ConversationList } from "./conversation-list";

/** A question in flight: shown below the stored messages until the answer is done or stopped. */
interface Pending {
  /** Conversation that was open when it was asked (null = new conversation). */
  origin: string | null;
  convId: string | null;
  question: string;
  blocks: AnswerBlock[];
  step: string | null;
  streaming: boolean;
  error?: string;
}

/**
 * Purser, the chat assistant. `?c=<id>` opens a conversation (`new` = empty), `?q=` (from ⌘K) asks once on load.
 * Without params the most recent conversation opens.
 */
export function PurserScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const c = params.get("c");
  const q = params.get("q");

  const list = usePurserConversations();
  const [query, setQuery] = useState("");
  const found = usePurserSearch(query);
  const searching = !!query.trim();
  const history = searching
    ? { items: found.data, loading: found.isLoading, error: found.isError ? found.error : null, onRetry: () => void found.refetch() }
    : { items: list.data, loading: list.isLoading, error: list.isError ? list.error : null, onRetry: () => void list.refetch() };
  const activeId = c ? (c === "new" ? null : c) : q ? null : (list.data?.[0]?.id ?? null);
  const waitingForDefault = !c && !q && list.isLoading;
  const conv = usePurserConversation(activeId);

  const [pending, setPending] = useState<Pending | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const streaming = !!pending?.streaming;
  const showPending = pending && (pending.convId === activeId || pending.origin === activeId);

  const appendMessages = useCallback(
    (id: string, msgs: PurserMessage[]) => {
      qc.setQueryData<Conversation>(purserKeys.conversation(id), (old) => (old ? { ...old, messages: [...old.messages, ...msgs] } : old));
      void qc.invalidateQueries({ queryKey: purserKeys.conversations() });
    },
    [qc],
  );

  const send = useCallback(
    async (raw: string) => {
      const question = raw.trim();
      if (!question || abortRef.current) return;
      const ac = new AbortController();
      abortRef.current = ac;
      let blocks: AnswerBlock[] = [];
      setPending({ origin: activeId, convId: activeId, question, blocks, step: "Reading…", streaming: true });
      let id = activeId;
      try {
        if (!id) {
          const created = await purserApi.createConversation({ title: question });
          id = created.id;
          qc.setQueryData<Conversation>(purserKeys.conversation(id), { ...created, messages: [] });
          const newId = id;
          setPending((p) => p && { ...p, convId: newId });
          router.replace(`/purser?c=${encodeURIComponent(newId)}`, { scroll: false });
          void qc.invalidateQueries({ queryKey: purserKeys.conversations() });
        }
        let done: { user: PurserMessage; message: PurserMessage } | null = null;
        for await (const ev of purserApi.send(id, question, ac.signal)) {
          if (ev.type === "step") setPending((p) => p && { ...p, step: ev.text });
          else if (ev.type === "token" || ev.type === "block") {
            blocks = applyEvent(blocks, ev);
            const next = blocks;
            setPending((p) => p && { ...p, step: null, blocks: next });
          } else if (ev.type === "done") done = { user: ev.user, message: ev.message };
          else if (ev.type === "error") throw new Error(ev.message);
        }
        const at = new Date().toISOString();
        appendMessages(
          id,
          done
            ? [done.user, done.message]
            : [
              { id: `local-u-${Date.now()}`, role: "user", text: question, created_at: at },
              { id: `local-a-${Date.now()}`, role: "assistant", blocks, status: "stopped", created_at: at },
            ],
        );
        setPending(null);
      } catch (err) {
        setPending((p) => p && { ...p, streaming: false, step: null, error: errorMessage(err) });
      } finally {
        abortRef.current = null;
      }
    },
    [activeId, appendMessages, qc, router],
  );

  const stop = () => abortRef.current?.abort();

  // ⌘K sends `?q=`: ask it once.
  const askedQ = useRef<string | null>(null);
  useEffect(() => {
    if (!q || askedQ.current === q) return;
    askedQ.current = q;
    queueMicrotask(() => void send(q));
  }, [q, send]);

  // Keep the newest content in view.
  const messageCount = conv.data?.messages.length ?? 0;
  const pendingSize = pending ? pending.blocks.length + (pending.blocks.at(-1)?.type === "text" ? (pending.blocks.at(-1) as { text: string }).text.length : 0) : 0;
  useEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight });
  }, [activeId, messageCount, pendingSize, pending?.step]);

  const messages = conv.data?.messages ?? [];
  const empty = activeId === null && !showPending;

  return (
    <div className="flex h-[calc(100dvh-128px-env(safe-area-inset-bottom))] min-h-0 shell:h-[calc(100dvh-66px)]">
      <ConversationList
        {...history}
        query={query}
        onQuery={setQuery}
        activeId={activeId}
        className="w-[260px] shrink-0 overflow-auto border-r border-line-soft bg-sunken max-[1099px]:hidden"
      />

      <section aria-label="Chat" className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[52px] shrink-0 items-center justify-between gap-2.5 border-b border-line-soft px-4 md:px-6">
          <div className="flex items-center gap-2.5">
            <AiMark size={20} className="rounded-[6px]" />
            <h1 className="m-0 text-[15px] font-semibold">Purser</h1>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="text-[12.5px] text-ink-4 max-md:hidden">Reads everything you can see · actions follow your approval rules</span>
            <Button variant="ghost" size="sm" aria-label="Conversations" onClick={() => setHistoryOpen(true)} className="size-9 px-0 min-[1100px]:hidden">
              <IconMenu size={16} />
            </Button>
            <Button variant="ghost" size="sm" aria-label="New conversation" onClick={() => router.push("/purser?c=new")} className="size-9 px-0 min-[1100px]:hidden">
              <IconPlus size={16} />
            </Button>
          </div>
        </header>

        <div ref={scroller} className="min-h-0 flex-1 overflow-auto">
          <div className="mx-auto flex w-full max-w-[860px] flex-col gap-[22px] px-4 pb-5 pt-5 md:px-6 md:pt-7" aria-live="polite" aria-busy={streaming}>
            {empty ? (
              <EmptyChat onAsk={(t) => void send(t)} disabled={streaming} />
            ) : waitingForDefault || (activeId && conv.isLoading) ? (
              <div className="flex flex-col gap-4">
                <Skeleton className="h-11 w-1/2 self-end" />
                <Skeleton className="h-6 w-4/5" />
                <Skeleton className="h-20" />
                <Skeleton className="h-20" />
              </div>
            ) : conv.isError ? (
              <ErrorState error={conv.error} onRetry={() => conv.refetch()} />
            ) : (
              messages.map((m) =>
                m.role === "user" ? (
                  <UserBubble key={m.id} text={m.text ?? ""} />
                ) : (
                  <Answer key={m.id} blocks={m.blocks ?? []} conversationId={activeId} stopped={m.status === "stopped"} />
                ),
              )
            )}

            {showPending && pending && (
              <>
                <UserBubble text={pending.question} />
                {pending.blocks.length > 0 && <Answer blocks={pending.blocks} conversationId={pending.convId} live={pending.streaming} />}
                {pending.streaming && pending.step && <Thinking step={pending.step} />}
                {pending.error && (
                  <div role="alert" className="flex flex-wrap items-center gap-3 rounded-card border border-block-line bg-block-tint px-3.5 py-3 text-[13px]">
                    <span className="text-block-ink">Purser couldn’t answer: {pending.error}</span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        const question = pending.question;
                        setPending(null);
                        void send(question);
                      }}
                    >
                      Ask again
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        <div className="mx-auto w-full max-w-[860px] shrink-0 px-4 pb-4 pt-3 md:px-6 md:pb-[18px]">
          {!empty && (
            <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-0.5 md:flex-wrap">
              {SUGGESTED_PROMPTS.map((t) => (
                <button
                  key={t}
                  type="button"
                  disabled={streaming}
                  onClick={() => void send(t)}
                  className="press h-[30px] shrink-0 rounded-[15px] border border-control bg-white px-3 text-[12.5px] text-ink-2 hover:bg-subtle disabled:opacity-50 max-md:h-9"
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <Composer onSend={(t) => void send(t)} onStop={stop} streaming={streaming} />
        </div>
      </section>

      <Sheet open={historyOpen} onClose={() => setHistoryOpen(false)} title="Conversations" width={360}>
        <ConversationList
          {...history}
          query={query}
          onQuery={setQuery}
          activeId={activeId}
          onNavigate={() => setHistoryOpen(false)}
        />
      </Sheet>
    </div>
  );
}

function Thinking({ step }: { step: string }) {
  return (
    <div className="flex items-center gap-2.5 text-[13px] text-ink-4" role="status">
      <span className="flex gap-1" aria-hidden="true">
        <span className="size-1.5 animate-pulse rounded-full bg-ai-cyan" />
        <span className="size-1.5 animate-pulse rounded-full bg-ai-blue [animation-delay:.15s]" />
        <span className="size-1.5 animate-pulse rounded-full bg-ai-coral [animation-delay:.3s]" />
      </span>
      {step}
    </div>
  );
}

function EmptyChat({ onAsk, disabled }: { onAsk: (t: string) => void; disabled: boolean }) {
  return (
    <div className="flex animate-up flex-col items-center gap-4 py-10 text-center md:py-16">
      <AiMark size={36} className="rounded-[10px]" />
      <div>
        <h2 className="m-0 text-[20px] font-semibold tracking-[-0.015em]">Ask Purser</h2>
        <p className="m-0 mx-auto mt-1.5 max-w-md text-[13.5px] text-ink-4">
          Answers come from your shipments, documents, messages and payments, with sources. Anything that leaves the company is drafted for your approval.
        </p>
      </div>
      <div className="flex max-w-xl flex-wrap justify-center gap-2">
        {STARTER_PROMPTS.map((t) => (
          <button
            key={t}
            type="button"
            disabled={disabled}
            onClick={() => onAsk(t)}
            className="press h-9 rounded-[18px] border border-control bg-white px-3.5 text-[13px] text-ink-2 hover:bg-subtle disabled:opacity-50"
          >
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

export function PurserFallback() {
  return (
    <div className="flex flex-col gap-4 p-6">
      <Skeleton className="h-8 w-40" />
      <Skeleton className="h-11 w-1/2 self-end" />
      <Skeleton className="h-24" />
    </div>
  );
}
