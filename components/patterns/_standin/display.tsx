"use client";

/**
 * F0-STANDIN: replace with RefChip, PartyChip, Checkbox, DiffView, Avatar from components/ui once F0 ui lands them.
 * Kept small and API-compatible with the catalogue in plan §3.6 so the swap is an import change.
 */
import Link from "next/link";
import { useEffect, useRef, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/toast";
import { usePatternsT } from "../i18n";

/** Mono reference chip: opens the record on click; a copy button sits beside it. */
export function RefChip({ value, href, className, size = "md" }: { value: string; href?: string; className?: string; size?: "sm" | "md" }) {
  const toast = useToast();
  const t = usePatternsT();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast(t("common.copied", { value }));
    } catch {
      /* clipboard blocked: nothing to do */
    }
  };
  const chip = cn(
    "mono inline-flex items-center whitespace-nowrap rounded-[6px] border border-line bg-subtle font-medium text-ink-2",
    size === "sm" ? "h-5 px-1.5 text-[11.5px]" : "h-6 px-2 text-[12.5px]",
  );
  return (
    <span className={cn("group/ref inline-flex shrink-0 items-center gap-0.5", className)}>
      {href ? (
        <Link href={href} className={cn(chip, "hover:border-ink-6 hover:text-ink")}>
          {value}
        </Link>
      ) : (
        <span className={chip}>{value}</span>
      )}
      <button
        type="button"
        onClick={copy}
        aria-label={t("common.copyValue", { value })}
        className="flex size-6 items-center justify-center rounded-[6px] text-ink-5 opacity-0 transition-opacity hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover/ref:opacity-100 max-md:hidden"
      >
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="9" y="9" width="12" height="12" rx="2" />
          <path d="M5 15V5a2 2 0 0 1 2-2h10" />
        </svg>
      </button>
    </span>
  );
}

/** Party chip: initials, name, country code, role. */
export function PartyChip({ name, country, role, href, className }: { name: string; country?: string | null; role?: string | null; href?: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const body = (
    <>
      <span aria-hidden="true" className="flex size-5 shrink-0 items-center justify-center rounded-full bg-control text-[9.5px] font-semibold text-ink-2">
        {initials}
      </span>
      <span className="truncate">{name}</span>
      {country && <span className="mono rounded-[4px] bg-canvas px-1 text-[10.5px] text-ink-4">{country}</span>}
      {role && <span className="text-ink-4">· {role}</span>}
    </>
  );
  const cls = cn("inline-flex min-w-0 max-w-full items-center gap-1.5 text-[13px] text-ink-2", className);
  return href ? (
    <Link href={href} className={cn(cls, "hover:text-ink")}>
      {body}
    </Link>
  ) : (
    <span className={cls}>{body}</span>
  );
}

export function Avatar({ name, size = 24, className }: { name: string; size?: number; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.42)) }}
      className={cn("flex shrink-0 items-center justify-center rounded-full bg-control font-semibold text-ink-2", className)}
    >
      {initials || "·"}
    </span>
  );
}

/** Native checkbox with the action colour and an indeterminate state. ≥ 44px hit area on phones. */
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
  if (typeof v === "boolean") return v ? "Yes" : "No";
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

/** Field-level change: label, old (struck, muted) → new. Masked values read "Hidden for your role". */
export function DiffView({ items, className, render }: { items: DiffItem[]; className?: string; render?: (item: DiffItem) => ReactNode }) {
  const t = usePatternsT();
  const notStated = t("common.notStated");
  return (
    <dl className={cn("m-0 grid grid-cols-[minmax(96px,auto)_1fr] gap-x-4 gap-y-1.5 text-[13px]", className)}>
      {items.map((d) => (
        <div key={d.field} className="contents">
          <dt className="text-ink-4">{d.label}</dt>
          <dd className="m-0 min-w-0">
            {render ? (
              render(d)
            ) : d.masked ? (
              <span className="inline-flex items-center gap-1 text-ink-4">
                <LockGlyph />
                {t("common.hiddenForRole")}
              </span>
            ) : (
              <span className="inline-flex flex-wrap items-baseline gap-x-1.5">
                <del className="break-words text-ink-4 decoration-ink-5">{displayValue(d.old, notStated)}</del>
                <span aria-hidden="true" className="text-ink-5">→</span>
                <ins className="break-words font-medium text-ink no-underline">{displayValue(d.new, notStated)}</ins>
              </span>
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function LockGlyph({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
