"use client";

/**
 * "Draft with AI" review for the quotation (QUO-02) and proforma (PI-01) editors (plan §6.3): the sales draft
 * (`requestAiDraft`) shown in the F0 review dialog, field by field, low confidence unticked. Accepted fields go
 * into the editor's state; nothing is saved until the person saves.
 */
import { DraftReviewDialog } from "@/components/ai";
import type { AiDraft as UiDraft } from "@/lib/api/ai-drafts";
import type { AiDraft, AiDraftField } from "@/lib/api/sales";

function display(v: unknown, yes: string, no: string): string {
  if (v === true) return yes;
  if (v === false) return no;
  if (v === null || v === undefined) return "";
  return String(v);
}

export function toUiDraft(d: AiDraft<unknown>, words: { yes: string; no: string; label?: (f: AiDraftField) => string }): UiDraft {
  return {
    draft_id: d.id,
    kind: d.kind,
    fields: d.fields.map((f) => ({
      path: f.path,
      label: words.label ? words.label(f) : f.label,
      value: display(f.value, words.yes, words.no),
      confidence: Number(f.confidence),
      reasoning: f.reason,
      evidence: f.sources.map((s) => ({ source_label: s.ref ? `${s.label}` : s.label, quote: s.quote ?? undefined })),
    })),
    missing: [],
    run: { id: d.id, model: d.model, prompt_version: d.prompt_version },
  };
}

export function SalesDraftReview({ draft, current, words, onApply, onClose }: { draft: AiDraft<unknown>; current?: Record<string, unknown>; words: { yes: string; no: string; label?: (f: AiDraftField) => string }; onApply: (paths: string[]) => void; onClose: () => void }) {
  return <DraftReviewDialog draft={toUiDraft(draft, words)} current={current} onApply={(fields) => onApply(fields.map((f) => f.path))} onClose={onClose} />;
}
