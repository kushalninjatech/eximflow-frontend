"use client";

import { useRef, useState, type ReactNode } from "react";
import type { Evidence } from "@/lib/api/core/types";
import { cn } from "@/lib/cn";
import { useFieldControl, withField, type FieldProps } from "@/components/ui/field";
import { useUiT } from "@/components/ui/i18n";
import { IconCheck, IconClose } from "@/components/ui/icons";
import { Kbd } from "@/components/ui/kbd";
import { bareInput, controlBorder, controlBox, controlFocusWithin, controlInvalid } from "@/components/ui/styles";
import m from "@/components/ui/motion.module.css";
import { ExplainPopover } from "./evidence";
import { AiMark, Confidence, LOW_CONFIDENCE } from "./mark";

export interface AiSuggestion {
  value: string;
  /** Human-readable value when `value` is an id or code. */
  display?: string;
  confidence: number;
  evidence: Evidence[];
  reasoning?: string;
  provenance?: { model?: string; prompt_version?: string; run_id?: string };
}

export type SuggestionState = "pending" | "accepted" | "edited" | "rejected";

/** "Suggested by AI · 97% confident · Why?" — shown under an AI-filled or AI-suggested field. */
export function SuggestionMeta({ suggestion, state = "accepted", onOpenEvidence, className }: { suggestion: AiSuggestion; state?: SuggestionState; onOpenEvidence?: (e: Evidence) => void; className?: string }) {
  const t = useUiT();
  return (
    <span className={cn("flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-ink-4", className)}>
      <span className="inline-flex items-center gap-1.5 font-medium text-ink-3">
        <AiMark size={12} />
        {state === "edited" ? t("ai.editedSuggestion") : t("ai.suggested")}
      </span>
      <Confidence value={suggestion.confidence} />
      <ExplainPopover explanation={{ reasoning: suggestion.reasoning, confidence: suggestion.confidence, evidence: suggestion.evidence, provenance: suggestion.provenance }} onOpenEvidence={onOpenEvidence} />
    </span>
  );
}

export interface SuggestionFieldProps extends FieldProps {
  value: string;
  onChange: (value: string) => void;
  /** The AI suggestion; omit or null when AI is off (the field is then a plain input). */
  suggestion?: AiSuggestion | null;
  onAccept?: (s: AiSuggestion) => void;
  onReject?: (s: AiSuggestion) => void;
  onOpenEvidence?: (e: Evidence) => void;
  placeholder?: string;
  mono?: boolean;
  disabled?: boolean;
  /** Render a different control (picker, MoneyInput…). Ghost text is then replaced by a suggestion bar. */
  render?: (props: { id: string; describedBy?: string; invalid: boolean }) => ReactNode;
}

/**
 * A field the AI can fill: an empty field shows the suggestion as ghost text — Tab accepts, Esc rejects, typing
 * edits. A field with a different value gets a suggestion bar (Accept · Reject · Why?). Nothing saves itself.
 */
export function SuggestionField(props: SuggestionFieldProps) {
  const { value, onChange, suggestion, onAccept, onReject, onOpenEvidence, placeholder, mono, disabled, render } = props;
  const t = useUiT();
  const f = useFieldControl(props);
  const [state, setState] = useState<SuggestionState>("pending");
  const [prevSuggestion, setPrevSuggestion] = useState(suggestion);
  if (suggestion !== prevSuggestion) {
    setPrevSuggestion(suggestion);
    setState("pending");
  }
  const input = useRef<HTMLInputElement>(null);
  const pending = !!suggestion && state === "pending" && value !== suggestion.value;
  const ghost = pending && !value && !render;
  const low = !!suggestion && suggestion.confidence < LOW_CONFIDENCE;
  const accept = () => {
    if (!suggestion) return;
    onChange(suggestion.value);
    setState("accepted");
    onAccept?.(suggestion);
  };
  const reject = () => {
    if (!suggestion) return;
    setState("rejected");
    onReject?.(suggestion);
  };
  const hintId = `${f.id}-ai`;
  const describedBy = [f.describedBy, suggestion && state !== "rejected" ? hintId : null].filter(Boolean).join(" ") || undefined;

  const control = render ? (
    render({ id: f.id, describedBy, invalid: f.invalid })
  ) : (
    <div
      className={cn(
        controlBox,
        controlFocusWithin,
        f.invalid ? controlInvalid : controlBorder,
        "relative",
        (state === "accepted" || state === "edited") && suggestion && "ring-ai border-transparent",
        ghost && "border-dashed",
      )}
    >
      {ghost && (
        <span aria-hidden="true" className={cn(m.ghostIn, "pointer-events-none absolute inset-y-0 start-3 end-24 flex items-center gap-1.5 truncate text-[13.5px] italic", low ? "text-warn-ink/70" : "text-ink-5", mono && "mono not-italic")}>
          {suggestion?.display ?? suggestion?.value}
        </span>
      )}
      <input
        ref={input}
        id={f.id}
        value={value}
        disabled={disabled}
        placeholder={ghost ? "" : placeholder}
        aria-invalid={f.invalid || undefined}
        aria-describedby={describedBy}
        onChange={(e) => {
          onChange(e.target.value);
          if (suggestion && state === "accepted" && e.target.value !== suggestion.value) setState("edited");
        }}
        onKeyDown={(e) => {
          if (!pending) return;
          if (e.key === "Tab" && !e.shiftKey && !value) {
            e.preventDefault();
            accept();
          } else if (e.key === "Escape") {
            e.preventDefault();
            e.stopPropagation();
            reject();
          }
        }}
        className={cn(bareInput, mono && "mono", "relative")}
      />
      {ghost && (
        <span className="flex shrink-0 items-center gap-1">
          <Kbd keys="tab" />
          <AiMark size={14} />
        </span>
      )}
    </div>
  );

  const node = (
    <div className={cn("flex flex-col gap-1.5", !props.label && props.className)}>
      {control}
      {suggestion && state !== "rejected" && (
        <div id={hintId} className="flex flex-wrap items-center justify-between gap-2" aria-live="polite">
          {pending ? (
            <span className={cn("flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-[12px]", low ? "text-warn-ink" : "text-ink-4")}>
              <span className="inline-flex items-center gap-1.5 font-medium text-ink-3">
                <AiMark size={12} />
                {value || render ? t("ai.suggestedValue", { value: suggestion.display ?? suggestion.value }) : t("ai.suggested")}
              </span>
              <Confidence value={suggestion.confidence} />
              <ExplainPopover explanation={{ reasoning: suggestion.reasoning, confidence: suggestion.confidence, evidence: suggestion.evidence, provenance: suggestion.provenance }} onOpenEvidence={onOpenEvidence} />
            </span>
          ) : (
            <SuggestionMeta suggestion={suggestion} state={state} onOpenEvidence={onOpenEvidence} />
          )}
          {pending && (
            <span className="flex items-center gap-1">
              <button type="button" onClick={accept} disabled={disabled} className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12.5px] font-medium text-action hover:bg-action-tint max-md:h-10">
                <IconCheck size={12} />
                {t("ai.accept")}
              </button>
              <button
                type="button"
                onClick={() => {
                  reject();
                  input.current?.focus();
                }}
                disabled={disabled}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12.5px] text-ink-4 hover:bg-subtle hover:text-ink max-md:h-10"
              >
                <IconClose size={11} />
                {t("ai.reject")}
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
  return withField(props, f.id, node);
}
