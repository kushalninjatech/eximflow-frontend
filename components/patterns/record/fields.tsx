"use client";

// W-02 Record page — inline edit for single fields, and drawers for sections (W-03 form in a sheet).
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { cn } from "@/lib/cn";
import { Sheet } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { RecordForm, useForm, validateField, type FieldSpec, type FormValues } from "../form/form";
import { usePatternsT } from "../i18n";
import { IconEdit } from "@/components/ui/icons";
import { HiddenForRole, NotStated } from "../table/cells";

export interface InlineFieldProps {
  label: string;
  /** What is shown when not editing. */
  display: ReactNode;
  /** The raw value the editor starts from. */
  value: string;
  /** Editor; `field` gives validation (required, pattern, decimals…). */
  field?: Omit<FieldSpec, "name" | "label">;
  onSave?: (value: string) => Promise<unknown>;
  /** Not editable for this person (role) — no edit affordance. */
  readOnly?: boolean;
  /** The person's role can't see this value. */
  hidden?: boolean;
  className?: string;
}

/**
 * One label/value row that edits in place: click or Enter to edit, Enter (⌘Enter in long text) to save, Esc to
 * cancel. Saving shows the new value at once; on failure it goes back and says why.
 */
export function InlineField({ label, display, value, field = { type: "text" }, onSave, readOnly, hidden, className }: InlineFieldProps) {
  const t = usePatternsT();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement>(null);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setPending(null);
  }
  useEffect(() => {
    if (editing) requestAnimationFrame(() => ref.current?.focus());
  }, [editing]);

  const editable = !!onSave && !readOnly && !hidden;
  const spec: FieldSpec = { ...field, name: "v", label } as FieldSpec;

  const commit = async () => {
    const problem = validateField(t, spec, { v: draft });
    if (problem) {
      setError(problem);
      return;
    }
    setEditing(false);
    if (draft === value) return;
    setPending(draft);
    try {
      await onSave!(draft);
    } catch (err) {
      setPending(null);
      if (err !== null) toast(t("record.saveFailed", { field: label, error: errorMessage(err) }), { tone: "block" });
    }
  };
  const keys = (e: KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setEditing(false);
      setError(null);
    } else if (e.key === "Enter" && (field.type !== "textarea" || e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void commit();
    }
  };

  const control = "w-full min-w-0 rounded-control border bg-panel px-2.5 text-[14px] text-ink outline-none focus:shadow-[0_0_0_3px_var(--color-action-tint)]";

  return (
    <div className={cn("group/field grid min-h-10 grid-cols-[minmax(96px,min(38%,15rem))_1fr] items-start gap-3 border-b border-line-soft py-1.5 last:border-b-0", className)}>
      <dt className="pt-1.5 text-[13px] text-ink-4 max-md:pt-3">{label}</dt>
      <dd className="m-0 min-w-0">
        {hidden ? (
          <span className="inline-flex pt-1.5">
            <HiddenForRole />
          </span>
        ) : editing ? (
          <div className="flex flex-col gap-1.5">
            {field.type === "select" ? (
              <select ref={ref} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} aria-label={label} className={cn(control, "h-9 max-md:h-11 pointer-coarse:h-11", error ? "border-block" : "border-action")}>
                <option value="">{t("form.choose")}</option>
                {field.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : field.type === "textarea" ? (
              <textarea ref={ref} value={draft} rows={3} onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} aria-label={label} className={cn(control, "py-2", error ? "border-block" : "border-action")} />
            ) : (
              <input
                ref={ref}
                type={field.type === "date" ? "date" : "text"}
                inputMode={field.type === "decimal" || field.type === "number" || field.type === "money" ? "decimal" : undefined}
                value={draft}
                onChange={(e) => {
                  setDraft(e.target.value);
                  setError(null);
                }}
                onKeyDown={keys}
                aria-label={label}
                aria-invalid={!!error}
                className={cn(control, "h-9 max-md:h-11 pointer-coarse:h-11", error ? "border-block" : "border-action", (field.type === "decimal" || field.type === "money") && "mono")}
              />
            )}
            {error && (
              <p role="alert" className="m-0 text-[12.5px] text-block-ink">
                {error}
              </p>
            )}
            <div className="flex gap-1.5">
              <button type="button" onClick={() => void commit()} className="h-8 rounded-control bg-ink px-3 text-[12.5px] font-medium text-on-ink max-md:h-11 pointer-coarse:h-11">
                {t("record.save")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditing(false);
                  setError(null);
                }}
                className="h-8 rounded-control px-2.5 text-[12.5px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11"
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        ) : editable ? (
          <button
            type="button"
            onClick={() => {
              setDraft(value);
              setEditing(true);
            }}
            aria-label={t("record.editField", { field: label })}
            className="-mx-2 flex min-h-8 w-[calc(100%+16px)] items-center justify-between gap-2 rounded-control px-2 text-start text-[14px] text-ink hover:bg-subtle max-md:min-h-11 pointer-coarse:min-h-11"
          >
            <span className={cn("min-w-0 break-words", pending !== null && "opacity-60")}>{pending !== null ? pending || <NotStated /> : display}</span>
            <IconEdit size={13} className="shrink-0 text-ink-4 opacity-0 transition-opacity group-hover/field:opacity-100" />
          </button>
        ) : (
          <span className="block min-h-8 py-1.5 text-[14px] text-ink">{display}</span>
        )}
      </dd>
    </div>
  );
}

/** Definition list wrapper for InlineFields. */
export function FieldList({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={cn("m-0 flex flex-col", className)}>{children}</dl>;
}

export interface SectionDrawerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  fields: FieldSpec[];
  initial: FormValues;
  /** Persist; reject with the API error to show it (422 errors land on fields). */
  onSave: (values: FormValues) => Promise<unknown>;
  saveLabel?: string;
  width?: number;
}

/** Edit a section of a record in a side drawer (full screen on phones). Unsaved changes are guarded. */
export function SectionDrawer({ open, onClose, title, fields, initial, onSave, saveLabel, width = 560 }: SectionDrawerProps) {
  const t = usePatternsT();
  const toast = useToast();
  const form = useForm(fields, initial);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<string | null>(null);
  const [confirmClose, setConfirmClose] = useState(false);

  const close = () => {
    if (form.dirty && !confirmClose) {
      setConfirmClose(true);
      return;
    }
    setConfirmClose(false);
    onClose();
  };

  const submit = async () => {
    setSummary(null);
    if (!form.validateAll()) return;
    setBusy(true);
    try {
      await onSave(form.values);
      toast(t("record.sectionSaved", { section: title }));
      form.reset(form.values);
      onClose();
    } catch (err) {
      // null = the person closed the conflict dialog keeping their colleague's version.
      if (err === null) {
        onClose();
        return;
      }
      setSummary(form.applyServerErrors(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={close} title={title} width={width}>
      <form noValidate
        className="flex min-h-full flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void submit();
          }
        }}
      >
        <div className="flex-1 p-5">
          <RecordForm fields={fields} form={form} disabled={busy} summary={summary} />
        </div>
        <div className="sticky bottom-0 flex flex-col gap-2 border-t border-line-soft bg-panel px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          {confirmClose && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warn-tint px-3 py-2 text-[13px] text-warn-ink">
              {t("record.unsaved")}
              <span className="flex gap-1.5">
                <button type="button" onClick={() => setConfirmClose(false)} className="h-8 rounded-control px-2.5 text-ink-2 hover:bg-panel max-md:h-11 pointer-coarse:h-11">
                  {t("record.keepEditing")}
                </button>
                <button type="button" onClick={close} className="h-8 rounded-control px-2.5 font-medium text-block-ink hover:bg-panel max-md:h-11 pointer-coarse:h-11">
                  {t("record.discard")}
                </button>
              </span>
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            <span className="me-auto text-[12px] text-ink-4 max-md:hidden">{t("record.saveHint")}</span>
            <button type="button" onClick={close} className="h-9 rounded-control px-3 text-[13px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
              {t("common.cancel")}
            </button>
            <button type="submit" disabled={busy} className="h-9 rounded-control bg-ink px-3.5 text-[13px] font-medium text-on-ink disabled:opacity-50 max-md:h-11 pointer-coarse:h-11 max-md:flex-1">
              {busy ? t("common.saving") : (saveLabel ?? t("record.saveSection", { section: title }))}
            </button>
          </div>
        </div>
      </form>
    </Sheet>
  );
}
