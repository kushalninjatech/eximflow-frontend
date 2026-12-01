"use client";

import { createContext, useContext, useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useUiT } from "./i18n";
import { IconAlert, IconLock } from "./icons";

/** Label, hint and error props every input accepts. With `label` set, the input wraps itself in a `Field`. */
export interface FieldProps {
  id?: string;
  label?: ReactNode;
  /** Keep the label for screen readers only (e.g. inside a table cell). */
  labelHidden?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Show "Optional" after the label (forms where most fields are required). */
  optional?: boolean;
  /** Withheld from this role: renders "Hidden for your role" instead of the control. */
  hidden?: boolean;
  className?: string;
}

interface FieldCtx {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required?: boolean;
}

const Ctx = createContext<FieldCtx | null>(null);

/**
 * The id, aria-describedby and invalid flag for a control: from its own field props (when it renders its own
 * `Field` via `withField`) or from the nearest enclosing `Field`.
 */
export function useFieldControl(own: FieldProps & { invalid?: boolean; describedBy?: string }) {
  const ctx = useContext(Ctx);
  const auto = useId();
  const ownsField = !!(own.label || own.hint || own.error);
  const id = own.id ?? (ownsField ? undefined : ctx?.id) ?? auto;
  const ownDescribed = ownsField ? [own.error ? `${id}-err` : null, !own.error && own.hint ? `${id}-hint` : null].filter(Boolean).join(" ") : ctx?.describedBy;
  return {
    id,
    describedBy: [ownDescribed, own.describedBy].filter(Boolean).join(" ") || undefined,
    invalid: own.invalid ?? (ownsField ? !!own.error : (ctx?.invalid ?? false)),
    required: own.required ?? ctx?.required,
  };
}

/** Label + control + hint/error, wired for assistive tech. */
export function Field({ id, label, labelHidden, hint, error, required, optional, hidden, className, children }: FieldProps & { children: ReactNode }) {
  const t = useUiT();
  const auto = useId();
  const fid = id ?? auto;
  const hintId = hint && !error ? `${fid}-hint` : undefined;
  const errId = error ? `${fid}-err` : undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      {label && (
        <label htmlFor={fid} className={cn("flex items-baseline gap-1.5 text-[13px] font-medium text-ink-2", labelHidden && "sr-only")}>
          {label}
          {required && (
            <span aria-hidden="true" className="text-block">
              *
            </span>
          )}
          {optional && <span className="text-[12px] font-normal text-ink-4">{t("field.optional")}</span>}
        </label>
      )}
      {hidden ? (
        <HiddenForRole />
      ) : (
        <Ctx.Provider value={{ id: fid, describedBy: [errId, hintId].filter(Boolean).join(" ") || undefined, invalid: !!error, required }}>{children}</Ctx.Provider>
      )}
      {error ? (
        <p id={errId} className="m-0 flex items-start gap-1.5 text-[12.5px] text-block-ink">
          <IconAlert size={13} className="mt-0.5 shrink-0" />
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="m-0 text-[12.5px] text-ink-4">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** "Hidden for your role" with a lock: data withheld by permissions (never a silent blank). */
export function HiddenForRole({ className }: { className?: string }) {
  const t = useUiT();
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-[13px] text-ink-4", className)}>
      <IconLock size={13} />
      {t("field.hiddenForRole")}
    </span>
  );
}

/** "Not stated" for missing values (never blank). */
export function NotStated({ className }: { className?: string }) {
  const t = useUiT();
  return <span className={cn("text-ink-4", className)}>{t("field.notStated")}</span>;
}

/** Wraps `node` in a Field when a label is given; otherwise returns it as is. Pass the id from `useFieldControl`. */
export function withField(props: FieldProps, id: string, node: ReactNode) {
  const { label, hint, error, required, optional, hidden, labelHidden, className } = props;
  if (!label && !hint && !error && !hidden) return node;
  return (
    <Field id={id} label={label} labelHidden={labelHidden} hint={hint} error={error} required={required} optional={optional} hidden={hidden} className={className}>
      {node}
    </Field>
  );
}
