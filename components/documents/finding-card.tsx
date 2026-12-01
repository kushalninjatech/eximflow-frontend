"use client";

import type { Ref } from "react";
import { DECISION_LABEL, SEVERITY, type DocumentField, type Finding, type FindingDecision } from "@/lib/api/documents/legacy";
import { cn } from "@/lib/cn";
import { toneBorder, toneSoft } from "@/lib/tone";
import { Button } from "@/components/ui/button";
import { IconCheck } from "@/components/ui/icons";
import { Pill } from "@/components/ui/primitives";

export function FindingCard({
  finding: f,
  field,
  docLabel,
  active,
  locked,
  index,
  onDecide,
  onFocusCard,
  onShowOnPage,
  ref,
}: {
  ref?: Ref<HTMLElement>;
  finding: Finding;
  field?: DocumentField;
  docLabel: string;
  active: boolean;
  locked: boolean;
  index: number;
  onDecide: (d: FindingDecision | null) => void;
  onFocusCard: () => void;
  onShowOnPage: () => void;
}) {
  const sev = SEVERITY[f.severity];
  const titleId = `finding-${f.id}`;
  return (
    <article
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      aria-current={active ? "true" : undefined}
      onFocus={onFocusCard}
      onClick={onFocusCard}
      className={cn(
        "animate-up overflow-hidden rounded-card border bg-white outline-none transition-[border-color,box-shadow,opacity] duration-200 hover:shadow-[0_6px_20px_-10px_rgb(24_24_27/0.18)]",
        f.decision ? "border-hairline opacity-[0.72]" : toneBorder[sev.tone],
        active && "opacity-100 shadow-[0_0_0_2px_var(--color-action)]",
      )}
      style={{ animationDelay: `${0.1 + index * 0.08}s` }}
    >
      <div className="flex items-center justify-between gap-2 px-3.5 pb-2 pt-3">
        <div className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className={cn("flex size-5 shrink-0 items-center justify-center rounded-md text-[11px] font-bold", toneSoft[sev.tone])}>{f.n}</span>
          <h2 id={titleId} className="m-0 text-[14px] font-semibold">
            <span className="sr-only">Finding {f.n}: </span>
            {f.title}
          </h2>
        </div>
        <Pill tone={sev.tone}>{sev.label}</Pill>
      </div>

      <div className="mono mx-3.5 overflow-hidden rounded-control border border-line-soft text-[12px]">
        <div className="flex gap-2.5 bg-block-tint px-2.5 py-1.5 text-[#991b1b]">
          <span aria-hidden="true">−</span>
          <span className="sr-only">On the {docLabel}:</span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{f.current}</span>
          <span className="shrink-0 font-sans text-block-ink">{docLabel}</span>
        </div>
        <div className="flex gap-2.5 bg-ok-tint px-2.5 py-1.5 text-[#166534]">
          <span aria-hidden="true">+</span>
          <span className="sr-only">Expected from {f.expected_source}:</span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">{f.expected}</span>
          <span className="shrink-0 font-sans text-ok-ink">{f.expected_source}</span>
        </div>
      </div>

      <p className="mx-3.5 mb-0 mt-2.5 text-[13px] leading-normal text-ink-3">{f.reasoning}</p>

      <div className="mx-3.5 mt-2 flex flex-wrap items-center gap-x-2 text-[12px] text-ink-4">
        <span>Evidence: page {field?.evidence.page ?? 1}{field ? ` · ${Math.round(field.confidence * 100)}% confident` : ""}</span>
        <button type="button" onClick={(e) => { e.stopPropagation(); onShowOnPage(); }} className="min-h-6 text-action hover:underline max-shell:min-h-11">
          Show on page
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-3.5 py-3">
        {f.decision === null ? (
          <>
            <Button size="sm" variant="primary" className="h-[30px] max-shell:h-11" disabled={locked} onClick={(e) => { e.stopPropagation(); onDecide("correct"); }}>
              Add to correction request
            </Button>
            <Button size="sm" className="h-[30px] max-shell:h-11" disabled={locked} aria-keyshortcuts={active ? "A" : undefined} onClick={(e) => { e.stopPropagation(); onDecide("accept"); }}>
              Accept as is
            </Button>
            <Button size="sm" className="h-[30px] max-shell:h-11" disabled={locked} onClick={(e) => { e.stopPropagation(); onDecide("dismiss"); }}>
              Not an issue
            </Button>
          </>
        ) : (
          <>
            <span role="status" className={cn("inline-flex items-center gap-1.5 text-[12.5px] font-medium", f.decision === "correct" ? "text-ok-ink" : "text-ink-3")}>
              <IconCheck size={13} strokeWidth={2.4} />
              {DECISION_LABEL[f.decision]}
            </span>
            {!locked && (
              <Button size="sm" variant="ghost" className="ml-auto h-[26px] max-shell:h-11" onClick={(e) => { e.stopPropagation(); onDecide(null); }}>
                Change
              </Button>
            )}
          </>
        )}
      </div>
    </article>
  );
}
