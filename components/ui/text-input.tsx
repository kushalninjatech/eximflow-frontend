"use client";

import { forwardRef, useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { getLocaleContext } from "@/lib/locale-context";
import { useFieldControl, withField, type FieldProps } from "./field";
import { useUiT } from "./i18n";
import { IconChevronDown, IconChevronUp, IconClose, IconMail } from "./icons";
import { add, compare, formatDecimal, parseDecimal, sub } from "./lib/decimal";
import { bareInput, controlBorder, controlBox, controlFocusWithin, controlInvalid } from "./styles";

/** Bordered control box with optional leading/trailing adornments; the input inside stays bare. */
export function InputBox({ invalid, disabled, leading, trailing, className, children, onMouseDown }: { invalid?: boolean; disabled?: boolean; leading?: ReactNode; trailing?: ReactNode; className?: string; children: ReactNode; onMouseDown?: ComponentProps<"div">["onMouseDown"] }) {
  return (
    <div aria-disabled={disabled || undefined} onMouseDown={onMouseDown} className={cn(controlBox, controlFocusWithin, invalid ? controlInvalid : controlBorder, disabled && "cursor-not-allowed bg-subtle text-ink-4", className)}>
      {leading && <span className="flex shrink-0 items-center text-ink-4">{leading}</span>}
      {children}
      {trailing && <span className="flex shrink-0 items-center gap-1 text-ink-4">{trailing}</span>}
    </div>
  );
}

type NativeInput = Omit<ComponentProps<"input">, "value" | "onChange" | "size" | "hidden">;

export interface TextInputProps extends NativeInput, FieldProps {
  value: string;
  onChange: (value: string) => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  invalid?: boolean;
  /** Show a clear button when there's a value. */
  clearable?: boolean;
  mono?: boolean;
  boxClassName?: string;
}

export const TextInput = forwardRef<HTMLInputElement, TextInputProps>(function TextInput(props, ref) {
  const { value, onChange, leading, trailing, invalid, clearable, mono, boxClassName, label, labelHidden, hint, error, required, optional, hidden, className, id, disabled, "aria-describedby": ad, ...rest } = props;
  const t = useUiT();
  const f = useFieldControl({ id, label, hint, error, invalid, required, describedBy: ad });
  const inner = useRef<HTMLInputElement | null>(null);
  const node = (
    <InputBox
      invalid={f.invalid}
      disabled={disabled}
      leading={leading}
      className={cn(!label && className, boxClassName)}
      trailing={
        clearable && value && !disabled ? (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-label={t("input.clear")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onChange("");
                inner.current?.focus();
              }}
              className="flex size-5 items-center justify-center rounded text-ink-4 hover:bg-subtle hover:text-ink"
            >
              <IconClose size={11} />
            </button>
            {trailing}
          </>
        ) : (
          trailing
        )
      }
    >
      <input
        ref={(el) => {
          inner.current = el;
          if (typeof ref === "function") ref(el);
          else if (ref) ref.current = el;
        }}
        id={f.id}
        value={value}
        disabled={disabled}
        aria-invalid={f.invalid || undefined}
        aria-describedby={f.describedBy}
        aria-required={f.required || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(bareInput, mono && "mono")}
        {...rest}
      />
    </InputBox>
  );
  return withField({ label, labelHidden, hint, error, required, optional, hidden, className }, f.id, node);
});

export interface TextareaProps extends Omit<ComponentProps<"textarea">, "value" | "onChange" | "hidden">, FieldProps {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  /** Grow with content up to this many rows. */
  maxRows?: number;
  /** Show "120 / 500" when set. */
  maxLength?: number;
}

export function Textarea({ value, onChange, invalid, maxRows = 12, rows = 3, maxLength, label, labelHidden, hint, error, required, optional, hidden, className, id, disabled, ...rest }: TextareaProps) {
  const f = useFieldControl({ id, label, hint, error, invalid, required });
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    const line = parseFloat(getComputedStyle(el).lineHeight) || 20;
    el.style.height = `${Math.min(el.scrollHeight + 2, line * maxRows + 18)}px`;
  }, [value, maxRows]);
  const node = (
    <div className={cn("relative", !label && className)}>
      <textarea
        ref={ref}
        id={f.id}
        rows={rows}
        value={value}
        disabled={disabled}
        maxLength={maxLength}
        aria-invalid={f.invalid || undefined}
        aria-describedby={f.describedBy}
        aria-required={f.required || undefined}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "block w-full resize-none rounded-control border bg-panel px-3 py-2 text-[13.5px] leading-5 text-ink outline-none transition-[border-color,box-shadow] placeholder:text-ink-5 focus:border-action focus:ring-3 focus:ring-action/15 disabled:cursor-not-allowed disabled:bg-subtle",
          f.invalid ? controlInvalid : controlBorder,
          maxLength ? "pb-6" : undefined,
        )}
        {...rest}
      />
      {maxLength && (
        <span aria-hidden="true" className={cn("pointer-events-none absolute bottom-1.5 end-2.5 text-[11px] tabular-nums", value.length > maxLength * 0.9 ? "text-warn-ink" : "text-ink-4")}>
          {value.length} / {maxLength}
        </span>
      )}
    </div>
  );
  return withField({ label, labelHidden, hint, error, required, optional, hidden, className }, f.id, node);
}

const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function isEmail(v: string): boolean {
  return EMAIL.test(v.trim());
}

/** Email with format check on blur ("Enter an email like name@company.com"). */
export function EmailInput(props: Omit<TextInputProps, "type">) {
  const t = useUiT();
  const [touched, setTouched] = useState(false);
  const bad = touched && !!props.value && !isEmail(props.value);
  return (
    <TextInput
      type="email"
      inputMode="email"
      autoComplete="email"
      spellCheck={false}
      leading={<IconMail size={14} />}
      {...props}
      error={props.error ?? (bad ? t("input.emailInvalid") : undefined)}
      onBlur={(e) => {
        setTouched(true);
        props.onBlur?.(e);
      }}
    />
  );
}

export interface NumberInputProps extends Omit<TextInputProps, "value" | "onChange" | "type" | "min" | "max" | "step" | "prefix"> {
  /** Canonical decimal string ("1250.5") or "" for empty. */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  step?: string;
  /** Max fraction digits allowed (e.g. 2 for USD, 3 for MT). */
  scale?: number;
  /** Show steppers (ArrowUp/ArrowDown always work). */
  steppers?: boolean;
  suffix?: ReactNode;
  prefix?: ReactNode;
}

/**
 * Exact decimal number entry: the value is a canonical decimal string, typing accepts the locale's separators,
 * display is grouped when not focused, ArrowUp/Down step (Shift ×10). Never a float.
 */
export function NumberInput({ value, onChange, min, max, step = "1", scale, steppers, suffix, prefix, onBlur, onFocus, onKeyDown, error, ...rest }: NumberInputProps) {
  const t = useUiT();
  const locale = getLocaleContext().formatLocale;
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value ? formatDecimal(value, locale) : "");
  const tooMany = scale !== undefined && value && value.includes(".") && value.split(".")[1].length > scale;
  const range = value && ((min !== undefined && compare(value, min) < 0) || (max !== undefined && compare(value, max) > 0));
  const ownError = tooMany ? t("input.tooManyDecimals", { scale: scale ?? 0 }) : range ? (min !== undefined && max !== undefined ? t("input.between", { min, max }) : min !== undefined ? t("input.atLeast", { min }) : t("input.atMost", { max: max ?? "" })) : undefined;

  const clamp = (v: string) => {
    if (min !== undefined && compare(v, min) < 0) return min;
    if (max !== undefined && compare(v, max) > 0) return max;
    return v;
  };
  const bump = (dir: 1 | -1, big = false) => {
    const s = big ? `${Number(step) * 10}` : step;
    const base = value || "0";
    const next = clamp(dir > 0 ? add(base, s) : sub(base, s));
    onChange(next);
    setDraft(null);
  };
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(e);
    if (e.key === "ArrowUp" || e.key === "ArrowDown") {
      e.preventDefault();
      bump(e.key === "ArrowUp" ? 1 : -1, e.shiftKey);
    }
  };
  return (
    <TextInput
      dir="ltr"
      {...rest}
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      leading={prefix}
      error={error ?? ownError}
      className={rest.className}
      boxClassName={cn("[&_input]:tabular-nums", rest.boxClassName)}
      onFocus={(e) => {
        setDraft(value ? formatDecimal(value, locale, { grouping: false }) : "");
        onFocus?.(e);
      }}
      onBlur={(e) => {
        setDraft(null);
        onBlur?.(e);
      }}
      onKeyDown={keys}
      onChange={(text) => {
        setDraft(text);
        if (text.trim() === "") onChange("");
        else {
          const parsed = parseDecimal(text, locale);
          if (parsed !== null) onChange(parsed);
        }
      }}
      trailing={
        <>
          {suffix && <span className="text-[12.5px] text-ink-4">{suffix}</span>}
          {steppers && !rest.disabled && (
            <span className="-me-1.5 flex flex-col max-md:hidden pointer-coarse:hidden">
              <button type="button" tabIndex={-1} aria-label={t("input.increase")} onMouseDown={(e) => e.preventDefault()} onClick={() => bump(1)} className="flex h-3.5 w-5 items-center justify-center rounded-sm text-ink-4 hover:bg-subtle hover:text-ink">
                <IconChevronUp size={10} />
              </button>
              <button type="button" tabIndex={-1} aria-label={t("input.decrease")} onMouseDown={(e) => e.preventDefault()} onClick={() => bump(-1)} className="flex h-3.5 w-5 items-center justify-center rounded-sm text-ink-4 hover:bg-subtle hover:text-ink">
                <IconChevronDown size={10} />
              </button>
            </span>
          )}
        </>
      }
    />
  );
}

/** Percent as a decimal string of the percentage ("12.5" = 12.5 %), 0–100 by default. */
export function PercentInput({ min = "0", max = "100", scale = 2, ...rest }: Omit<NumberInputProps, "suffix">) {
  return <NumberInput min={min} max={max} scale={scale} step="1" {...rest} suffix="%" />;
}
