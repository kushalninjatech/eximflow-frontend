"use client";

import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";

/** Message box: Enter sends, Shift+Enter adds a line; the send button turns into Stop while an answer streams. */
export function Composer({ onSend, onStop, streaming }: { onSend: (text: string) => void; onStop: () => void; streaming: boolean }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);
  const id = useId();

  // grow with the text up to ~6 lines
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  const submit = () => {
    if (streaming || !text.trim()) return;
    onSend(text.trim());
    setText("");
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <div className="rounded-[14px] bg-ai-full p-px">
      <div className="flex items-end gap-2.5 rounded-[13px] bg-white py-2 pl-3.5 pr-2">
        <label htmlFor={id} className="sr-only">Message Purser</label>
        <textarea
          id={id}
          ref={ref}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Ask anything, or tell it what to do"
          className="max-h-40 min-h-9 min-w-0 flex-1 resize-none border-0 bg-transparent py-[7px] text-[14px] leading-[1.5] outline-none placeholder:text-ink-4"
        />
        {streaming ? (
          <button type="button" aria-label="Stop answer" onClick={onStop} className="press flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ink text-white hover:bg-navy max-md:size-11">
            <span aria-hidden="true" className="size-3 rounded-[2px] bg-white" />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Send"
            onClick={submit}
            disabled={!text.trim()}
            className="press flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ink text-white hover:bg-navy disabled:opacity-40 max-md:size-11"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M5 12h14M13 6l6 6-6 6" />
            </svg>
          </button>
        )}
      </div>
    </div>
  );
}
