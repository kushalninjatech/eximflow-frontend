"use client";

/**
 * Small pieces the risk screens share (SCR-01, INS-01, CLM-01, CLM-02): the P1 permission check, issue text by
 * code, per-currency money lines, a reason dialog, summary tiles and section cards. Built on the F0 primitives;
 * nothing here is imported by another module (cross-module links go by URL).
 */
import { useCallback, useEffect, useId, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { cn } from "@/lib/cn";
import { getApiMode } from "@/lib/api/core/config";
import { isApiError } from "@/lib/api/core/errors";
import { usePermissions } from "@/lib/permissions";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { riskPermissionsFor } from "@/lib/api/risk";
import type { Money } from "@/lib/api/risk/types";
import { Button, Dialog, DialogBody, MoneyText, Textarea } from "@/components/ui";
import type { Tone } from "@/lib/api/core/types";

/**
 * Whether the signed-in person holds a permission, including the P1 ones not in the generated enum yet
 * (`screening:decide`, `claims:settle`). In mock mode those follow the demo role (`riskPermissionsFor`).
 */
export function useRiskCan(permission: string): boolean {
  const { permissions, role } = usePermissions();
  if ((permissions as readonly string[]).includes(permission)) return true;
  if (getApiMode() === "mock" && role) return riskPermissionsFor(role).includes(permission);
  return false;
}

/** The catalogue text for an API error's `code` (409 guards), else the shared error text. */
export function useIssueText(lookup: Record<string, string>): (err: unknown) => string {
  const errorText = useErrorText();
  return (err) => {
    if (isApiError(err) && err.code && lookup[err.code]) return lookup[err.code];
    return errorText(err);
  };
}

/** Field errors from a 422, keyed like the form ("claimed.amount"). */
export function fieldErrorsOf(err: unknown): Record<string, string> {
  return isApiError(err, "validation") ? err.fieldErrors : {};
}

/** One line per currency; never a mixed total. */
export function MoneyLines({ values, empty, className, size = "md" }: { values: readonly Money[]; empty?: ReactNode; className?: string; size?: "sm" | "md" | "lg" }) {
  if (!values.length) return <span className={cn("text-ink-4", className)}>{empty ?? "—"}</span>;
  return (
    <span className={cn("flex flex-col gap-0.5", className)}>
      {values.map((m) => (
        <MoneyText key={m.currency} amount={m.amount} currency={m.currency} size={size} />
      ))}
    </span>
  );
}

const TILE_TONE: Record<Tone, string> = {
  neutral: "",
  info: "",
  ok: "",
  warn: "border-warn-line bg-warn-tint/50",
  block: "border-block-line bg-block-tint/50",
};

/** A summary tile above a list; clickable tiles apply a quick filter. */
export function SummaryTile({ label, children, hint, tone = "neutral", onClick, active, loading }: { label: string; children: ReactNode; hint?: ReactNode; tone?: Tone; onClick?: () => void; active?: boolean; loading?: boolean }) {
  const body = (
    <>
      <span className="text-[12px] font-medium leading-4 text-ink-3">{label}</span>
      <span className="text-[17px] font-semibold leading-6 tracking-[-0.01em] text-ink tabular sm:text-[20px] sm:leading-7">{loading ? <span className="skeleton inline-block h-6 w-16 rounded-chip" /> : children}</span>
      {hint && <span className="text-[12px] text-ink-3 max-sm:hidden">{hint}</span>}
    </>
  );
  const cls = cn(
    "flex min-w-0 flex-col items-start gap-1 rounded-card border border-hairline bg-panel px-3 py-2.5 text-start sm:px-4 sm:py-3 shadow-raise transition-colors duration-150",
    TILE_TONE[tone],
    onClick && "press hover:border-line focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action",
    active && "ring-2 ring-action/40",
  );
  return onClick ? (
    <button type="button" onClick={onClick} aria-pressed={active} className={cls}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** A titled card inside a record or settings page. */
export function SectionCard({ title, description, actions, children, className, id, tone }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; id?: string; tone?: "warn" | "block" | "ok" }) {
  const hid = useId();
  return (
    <section
      id={id}
      aria-labelledby={hid}
      className={cn(
        "min-w-0 rounded-card border bg-panel shadow-raise",
        tone === "warn" ? "border-warn-line" : tone === "block" ? "border-block-line" : tone === "ok" ? "border-ok-line" : "border-hairline",
        className,
      )}
    >
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-hairline px-4 py-3">
        <div className="min-w-0">
          <h2 id={hid} className="m-0 text-[14px] font-semibold text-ink">
            {title}
          </h2>
          {description && <p className="m-0 mt-0.5 text-[12.5px] text-ink-4">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className="px-4 py-3.5">{children}</div>
    </section>
  );
}

/**
 * Ask for a reason (≥ `min` characters) before a move that needs one: reject, withdraw, decide a match, cancel a
 * declaration, decline a PO. Shows a live count and the server's refusal under the field.
 */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  label,
  help,
  confirmLabel,
  tone = "default",
  min = 10,
  onConfirm,
  children,
  initial = "",
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  label: string;
  help?: ReactNode;
  confirmLabel: string;
  tone?: "default" | "danger";
  min?: number;
  onConfirm: (reason: string) => Promise<unknown>;
  children?: ReactNode;
  initial?: string;
}) {
  const t = useT("risk");
  const errorText = useErrorText();
  const [reason, setReason] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  useResetOnOpen(open, () => {
      setReason(initial);
      setError(null);
      setTouched(false);
  });
  const fieldId = useId();
  // The native dialog focuses its first control (Close); the reason is what the person came to type.
  useEffect(() => {
    if (!open) return;
    const id = requestAnimationFrame(() => (document.getElementById(fieldId) as HTMLTextAreaElement | null)?.focus());
    return () => cancelAnimationFrame(id);
  }, [open, fieldId]);
  const short = reason.trim().length < min;
  const submit = async () => {
    setTouched(true);
    if (short) return;
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      dismissible={!busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("kit.cancel")}
          </Button>
          <Button variant={tone === "danger" ? "dangerSolid" : "primary"} loading={busy} onClick={submit}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <DialogBody>
        <form
          noValidate
          className="flex flex-col gap-3"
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
          {children}
          <Textarea
            id={fieldId}
            label={label}
            value={reason}
            onChange={setReason}
            rows={3}
            required
            autoFocus
            hint={help ?? t("kit.reasonCount", { count: reason.trim().length, min })}
            error={touched && short ? t("kit.reasonShort", { min }) : (error ?? undefined)}
          />
        </form>
      </DialogBody>
    </Dialog>
  );
}

/**
 * Reset a form's state each time its dialog opens. Runs during render (React's "adjust state when a prop changes"
 * pattern), so the first open frame already shows the fresh values and no effect cascades.
 */
export function useResetOnOpen(open: boolean, reset: () => void): void {
  const [prev, setPrev] = useState(open);
  if (open !== prev) {
    setPrev(open);
    if (open) reset();
  }
}

/** One search param as state (an open drawer's id, a tab): replaces the URL without scrolling. */
export function useUrlParam(key: string): [string | null, (value: string | null) => void] {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const value = params.get(key);
  const set = useCallback(
    (v: string | null) => {
      const next = new URLSearchParams(window.location.search);
      if (v === null || v === "") next.delete(key);
      else next.set(key, v);
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [key, pathname, router],
  );
  return [value, set];
}

/** Set several search params in one navigation (avoids two replaces racing). */
export function useSetUrlParams(): (patch: Record<string, string | null>) => void {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(
    (patch) => {
      const next = new URLSearchParams(window.location.search);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === "") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router],
  );
}

/** A small label: value row used in calculation breakdowns. */
export function CalcRow({ label, value, strong, note }: { label: ReactNode; value: ReactNode; strong?: boolean; note?: ReactNode }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 py-1.5", strong && "border-t border-hairline pt-2.5")}>
      <span className={cn("text-[13px]", strong ? "font-medium text-ink" : "text-ink-3")}>
        {label}
        {note && <span className="block text-[11.5px] text-ink-4">{note}</span>}
      </span>
      <span className={cn("tabular text-end", strong ? "text-[14px] font-semibold" : "text-[13px]")}>{value}</span>
    </div>
  );
}

/** Download rows as CSV (values as shown: decimal strings stay exact). */
export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]): void {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(esc).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
