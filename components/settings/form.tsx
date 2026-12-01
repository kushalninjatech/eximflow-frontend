"use client";

import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Select as StyledSelect, type Option } from "@/components/ui/combobox";

export const inputClass =
  "h-11 w-full min-w-0 rounded-control border border-control bg-white px-3 text-[14px] text-ink outline-none transition-colors placeholder:text-ink-5 focus:border-action aria-[invalid=true]:border-block md:h-10 disabled:bg-subtle disabled:text-ink-4";

/**
 * Label + control + hint/error. The control is rendered by `children(id, describedBy)` so
 * any input or select gets a real `<label for>` and `aria-describedby`.
 */
export function Field({
  label,
  hint,
  error,
  className,
  children,
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string;
  className?: string;
  children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: boolean }) => ReactNode;
}) {
  const id = useId();
  const msgId = `${id}-msg`;
  const hasMsg = Boolean(error || hint);
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-[13px] text-ink-3">
        {label}
      </label>
      {children({ id, "aria-describedby": hasMsg ? msgId : undefined, "aria-invalid": error ? true : undefined })}
      {error ? (
        <span id={msgId} className="text-[12.5px] text-block-ink">
          {error}
        </span>
      ) : hint ? (
        <span id={msgId} className="text-[12px] text-ink-4">
          {hint}
        </span>
      ) : null}
    </div>
  );
}

export function TextInput({ className, ...rest }: ComponentProps<"input">) {
  return <input className={cn(inputClass, className)} {...rest} />;
}

/** The shared styled select, wired to `Field`'s props: `<Select {...a} value onChange options />`. */
export function Select({
  id,
  value,
  onChange,
  options,
  placeholder,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  options: Option[];
  placeholder?: string;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
}) {
  return <StyledSelect id={id} value={value} onChange={onChange} options={options} placeholder={placeholder} invalid={invalid} describedBy={describedBy} className={className} />;
}

/** Section heading used by every settings tab. */
export function SectionHead({ title, description, actions }: { title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5">
      <div className="min-w-0">
        <h2 className="m-0 text-[17px] font-semibold">{title}</h2>
        {description && <p className="m-0 mt-[3px] text-[13px] text-ink-4">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Sticky-ish save bar shown under a form. */
export function SaveBar({ dirty, saving, onReset, label = "Save changes" }: { dirty: boolean; saving: boolean; onReset: () => void; label?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line-soft pt-4">
      {dirty && <span className="mr-auto text-[12.5px] text-ink-4">You have unsaved changes</span>}
      <button type="button" onClick={onReset} disabled={!dirty || saving} className="press h-11 rounded-control border border-control bg-white px-3.5 text-[13px] text-ink-2 hover:bg-subtle disabled:opacity-50 md:h-9">
        Discard
      </button>
      <button type="submit" disabled={!dirty || saving} className="press h-11 rounded-control bg-ink px-4 text-[13px] font-medium text-white hover:bg-navy disabled:opacity-50 md:h-9">
        {saving ? "Saving…" : label}
      </button>
    </div>
  );
}
