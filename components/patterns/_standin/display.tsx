"use client";

/**
 * Display pieces the patterns use, on F0 ui's primitives (RefChip, PartyChip, Avatar, DiffView). `Checkbox` stays
 * here on purpose: tables need a bare native checkbox (shift-click ranges, indeterminate header state) rather than
 * the labelled form control in components/ui.
 */
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Avatar as UiAvatar, DiffView as UiDiffView, IconLock } from "@/components/ui";
import { usePatternsT } from "../i18n";
import { formatAbsolute } from "../table/cells";

export { RefChip, PartyChip } from "@/components/ui";

/** Initials avatar sized in px (maps to the catalogue's sizes). */
export function Avatar({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  const s = size <= 20 ? "xs" : size <= 26 ? "sm" : size <= 32 ? "md" : "lg";
  return <UiAvatar name={name} size={s} className={className} />;
}

/** Native checkbox with the action colour and an indeterminate state. */
export function Checkbox({ indeterminate, className, ...rest }: Omit<ComponentProps<"input">, "type"> & { indeterminate?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = !!indeterminate;
  }, [indeterminate]);
  return <input ref={ref} type="checkbox" className={cn("size-4 shrink-0 cursor-pointer rounded-[4px] accent-action", className)} {...rest} />;
}

export interface DiffItem {
  field: string;
  label: string;
  old?: unknown;
  new?: unknown;
  masked?: boolean;
}

export function displayValue(v: unknown, notStated: string): string {
  if (v === null || v === undefined || v === "") return notStated;
  if (typeof v === "boolean") return v ? "✓" : "✗";
  if (typeof v === "string" && /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-][\d:]+)?)?$/.test(v)) return formatAbsolute(v, v.length > 10);
  if (Array.isArray(v)) return v.map((x) => displayValue(x, notStated)).join(", ");
  if (typeof v === "object") {
    const o = v as Record<string, unknown>;
    if ("amount" in o && "currency" in o) return `${o.amount} ${o.currency}`;
    if ("value" in o && "unit" in o) return `${o.value} ${o.unit}`;
    if ("label" in o) return String(o.label);
    if ("name" in o) return String(o.name);
    return JSON.stringify(v);
  }
  return String(v);
}

function Hidden() {
  const t = usePatternsT();
  return (
    <span className="inline-flex items-center gap-1 text-ink-4">
      <IconLock size={12} />
      {t("common.hiddenForRole")}
    </span>
  );
}

/** Field-level changes (old → new). Masked values read "Hidden for your role". */
export function DiffView({ items, className, render }: { items: DiffItem[]; className?: string; render?: (item: DiffItem) => ReactNode }) {
  const t = usePatternsT();
  const notStated = t("common.notStated");
  const show = (v: unknown) => (v === null || v === undefined || v === "" ? null : displayValue(v, notStated));
  const open = items.filter((d) => !d.masked);
  const masked = items.filter((d) => d.masked);
  return (
    <div className={className}>
      {open.length > 0 && (
        <UiDiffView
          changes={open.map((d) => ({
            field: d.field,
            label: d.label,
            before: render ? render({ ...d, new: d.old }) : show(d.old),
            after: render ? render(d) : show(d.new),
          }))}
        />
      )}
      {masked.map((d) => (
        <div key={d.field} className="flex items-center gap-3 border-t border-hairline py-2 text-[13px] first:border-t-0">
          <span className="w-[28%] shrink-0 text-[12.5px] text-ink-4">{d.label}</span>
          <span className="text-ink-3">
            {t("common.changed")} · <Hidden />
          </span>
        </div>
      ))}
    </div>
  );
}

export function LockGlyph({ size = 12 }: { size?: number }) {
  return <IconLock size={size} />;
}
