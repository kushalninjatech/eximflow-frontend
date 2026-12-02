"use client";

import { forwardRef, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { MAX_QUESTION_LENGTH, validateQuestion } from "@/lib/api/purser";
import { IconArrowUp } from "@/components/ui/icons";

export interface ComposerHandle {
  focus: () => void;
  setText: (text: string) => void;
}

function subscribeOnline(fn: () => void) {
  window.addEventListener("online", fn);
  window.addEventListener("offline", fn);
  return () => {
    window.removeEventListener("online", fn);
    window.removeEventListener("offline", fn);
  };
}

/** True while the browser is offline (the shell shows the banner; the composer only disables itself). */
export function useOffline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => !navigator.onLine,
    () => false,
  );
}

/**
 * The question box: Enter asks, Shift+Enter adds a line, Stop while an answer streams. Grows up to ~8 lines.
 * `onAsk` returns false when the question wasn't taken (keeps the text).
 */
export const Composer = forwardRef<ComposerHandle, { onAsk: (text: string) => boolean | Promise<boolean>; onStop?: () => void; streaming?: boolean; disabledReason?: string | null; compact?: boolean; id?: string; autoFocus?: boolean }>(
  function Composer({ onAsk, onStop, streaming, disabledReason, compact, id = "purser-composer", autoFocus }, ref) {
    const t = useT("purser");
    const [text, setText] = useState("");
    const [problem, setProblem] = useState<"empty" | "tooLong" | null>(null);
    const area = useRef<HTMLTextAreaElement>(null);
    const offline = useOffline();
    const blocked = disabledReason ?? (offline ? t("composer.offline") : null);

    useImperativeHandle(ref, () => ({
      focus: () => area.current?.focus(),
      setText: (v: string) => {
        setText(v);
        requestAnimationFrame(() => area.current?.focus());
      },
    }));

    useLayoutEffect(() => {
      const el = area.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = `${Math.min(el.scrollHeight, compact ? 160 : 220)}px`;
    }, [text, compact]);

    const submit = async () => {
      if (streaming || blocked) return;
      const p = validateQuestion(text);
      setProblem(p);
      if (p) return;
      const ok = await onAsk(text.trim());
      if (ok !== false) setText("");
    };

    const near = text.length > MAX_QUESTION_LENGTH * 0.8;
    const hintId = `${id}-hint`;
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="w-full"
      >
        <label htmlFor={id} className="sr-only">
          {t("composer.label")}
        </label>
        <div
          className={cn(
            "flex items-end gap-2 rounded-[14px] border border-control bg-panel p-1.5 shadow-raise transition-[border-color,box-shadow] duration-150 focus-within:border-action focus-within:shadow-[var(--shadow-focus)]",
            blocked && "opacity-70",
          )}
        >
          <textarea
            ref={area}
            id={id}
            value={text}
            autoFocus={autoFocus}
            disabled={!!blocked}
            onChange={(e) => {
              setText(e.target.value);
              if (problem) setProblem(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void submit();
              }
              if (e.key === "Escape" && streaming) onStop?.();
            }}
            rows={1}
            dir="auto"
            placeholder={blocked ?? t("composer.placeholder")}
            aria-describedby={hintId}
            aria-invalid={problem ? true : undefined}
            className={cn(
              "max-h-[220px] min-h-10 flex-1 max-md:min-h-11 pointer-coarse:min-h-11 resize-none border-0 bg-transparent px-2.5 py-2 text-[14.5px] leading-[22px] text-ink outline-none placeholder:text-ink-4 disabled:cursor-not-allowed max-md:text-[16px]",
              compact && "text-[14px]",
            )}
          />
          {streaming ? (
            <button
              type="button"
              onClick={onStop}
              aria-label={t("composer.stop")}
              className="press flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line bg-panel text-ink hover:bg-subtle max-md:size-11 pointer-coarse:size-11"
            >
              <span aria-hidden="true" className="size-3 rounded-[3px] bg-ink" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!text.trim() || !!blocked}
              aria-label={t("composer.send")}
              className="press flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-ink text-on-ink transition-opacity hover:bg-ink-2 disabled:opacity-30 max-md:size-11 pointer-coarse:size-11"
            >
              <IconArrowUp size={16} />
            </button>
          )}
        </div>
        <div id={hintId} className="mt-1.5 flex min-h-4 items-center justify-between gap-3 px-1 text-[11.5px] text-ink-4">
          {problem ? (
            <span role="alert" className="text-block-ink">
              {t(`composer.${problem}`)}
            </span>
          ) : (
            <span className="max-md:hidden">{t("composer.hint")}</span>
          )}
          {near && <span className={cn("tabular-nums", text.length > MAX_QUESTION_LENGTH && "text-block-ink")}>{t("composer.counter", { count: formatNumber(text.length) })}</span>}
        </div>
      </form>
    );
  },
);
