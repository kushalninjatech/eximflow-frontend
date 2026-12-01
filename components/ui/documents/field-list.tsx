"use client";

import { useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { AiMark, Confidence, LOW_CONFIDENCE } from "@/components/ai/mark";
import { useUiT } from "../i18n";
import { IconAlert, IconCheck, IconEdit } from "../icons";
import { NotStated } from "../field";

export interface ExtractedField {
  key: string;
  label: string;
  value: string | null;
  /** 0–1; undefined for values a person typed. */
  confidence?: number;
  /** Matches the record (ok), differs (mismatch), or wasn't found (missing). */
  status?: "ok" | "mismatch" | "missing";
  /** What the record says, for mismatches. */
  expected?: string;
  /** Evidence box id in the PdfViewer. */
  boxId?: string;
  mono?: boolean;
}

export interface FieldListProps {
  fields: ExtractedField[];
  /** Highlighted field (synced with the viewer's active box). */
  active?: string | null;
  onSelect?: (f: ExtractedField) => void;
  /** Correct a value inline (Enter saves, Esc cancels). Omit to make the list read-only. */
  onEdit?: (key: string, value: string) => void;
  title?: ReactNode;
  className?: string;
}

/**
 * Fields read from a document with their confidence and status. ↑/↓ move, Enter shows the evidence, E edits.
 * Low confidence and mismatches lead with the warn/block tone so review starts there.
 */
export function FieldList({ fields, active, onSelect, onEdit, title, className }: FieldListProps) {
  const t = useUiT();
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const focusAt = (i: number) => list.current?.querySelectorAll<HTMLElement>("[data-field]")[i]?.focus();
  const onKey = (e: KeyboardEvent<HTMLLIElement>, i: number, f: ExtractedField) => {
    if (editing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      focusAt(Math.min(fields.length - 1, i + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusAt(Math.max(0, i - 1));
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect?.(f);
    } else if (e.key.toLowerCase() === "e" && onEdit) {
      e.preventDefault();
      setEditing(f.key);
      setDraft(f.value ?? "");
    }
  };
  const ai = fields.filter((f) => f.confidence !== undefined).length;
  const attention = fields.filter((f) => f.status === "mismatch" || f.status === "missing" || (f.confidence !== undefined && f.confidence < LOW_CONFIDENCE)).length;
  return (
    <section className={cn("flex min-w-0 flex-col", className)} aria-label={typeof title === "string" ? title : t("fields.title")}>
      <header className="flex items-center justify-between gap-2 px-1 pb-2">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-ink">
          {ai > 0 && <AiMark size={14} />}
          {title ?? t("fields.title")}
        </div>
        <span className={cn("text-[12px]", attention ? "text-warn-ink" : "text-ok-ink")}>{attention ? t("fields.needReview", { count: attention }) : t("fields.allGood")}</span>
      </header>
      <ul ref={list} className="m-0 flex list-none flex-col divide-y divide-hairline rounded-card border border-hairline bg-panel p-0">
        {fields.map((f, i) => {
          const low = f.confidence !== undefined && f.confidence < LOW_CONFIDENCE;
          const on = active === f.key || active === f.boxId;
          return (
            <li
              key={f.key}
              data-field
              tabIndex={0}
              aria-current={on || undefined}
              onKeyDown={(e) => onKey(e, i, f)}
              onClick={() => editing !== f.key && onSelect?.(f)}
              className={cn("group relative flex cursor-pointer flex-col gap-1 px-3.5 py-2.5 outline-none transition-colors first:rounded-t-card last:rounded-b-card hover:bg-subtle focus-visible:bg-subtle focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-action/40", on && "bg-action-tint/60 hover:bg-action-tint/60")}
            >
              {on && <span aria-hidden="true" className="absolute inset-y-2 start-0 w-0.5 rounded-full bg-action" />}
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] text-ink-4">{f.label}</span>
                <span className="flex items-center gap-1.5">
                  {f.status === "mismatch" && (
                    <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-block-ink">
                      <IconAlert size={11} />
                      {t("fields.mismatch")}
                    </span>
                  )}
                  {f.status === "ok" && <IconCheck size={12} className="text-ok" aria-label={t("fields.matches")} />}
                  {f.confidence !== undefined && <Confidence value={f.confidence} bar />}
                </span>
              </div>
              {editing === f.key ? (
                <form
                  className="flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    onEdit?.(f.key, draft);
                    setEditing(null);
                    requestAnimationFrame(() => focusAt(i));
                  }}
                >
                  <input
                    autoFocus
                    aria-label={f.label}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") {
                        e.preventDefault();
                        setEditing(null);
                        focusAt(i);
                      }
                    }}
                    className={cn("h-8 min-w-0 flex-1 rounded-control border border-action bg-panel px-2 text-[13.5px] outline-none ring-3 ring-action/15", f.mono && "mono")}
                  />
                  <button type="submit" className="h-8 rounded-control bg-ink px-2.5 text-[12.5px] font-medium text-on-ink">
                    {t("fields.save")}
                  </button>
                </form>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <span className={cn("min-w-0 break-words text-[13.5px]", low ? "text-warn-ink" : "text-ink", f.mono && "mono text-[13px]")}>{f.value ?? <NotStated />}</span>
                  {onEdit && (
                    <button
                      type="button"
                      aria-label={t("fields.edit", { label: f.label })}
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditing(f.key);
                        setDraft(f.value ?? "");
                      }}
                      className="flex size-6 shrink-0 items-center justify-center rounded-md text-ink-5 opacity-0 transition-opacity hover:bg-line hover:text-ink focus-visible:opacity-100 group-hover:opacity-100 group-focus-visible:opacity-100 max-md:size-9 max-md:opacity-100"
                    >
                      <IconEdit size={12} />
                    </button>
                  )}
                </div>
              )}
              {f.status === "mismatch" && f.expected && <span className="text-[12px] text-ink-4">{t("fields.expected", { value: f.expected })}</span>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
