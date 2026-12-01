"use client";

/**
 * Pieces the customs, LC and bank screens share: today's date in the workspace zone, a titled panel, a reason
 * dialog for moves that need one, the error code of a failed write, and a day countdown.
 */
import { useState, type ReactNode } from "react";
import { ApiError } from "@/lib/api/core/errors";
import { dayKey } from "@/lib/dates";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { useNow } from "@/lib/use-now";
import { usePermissions } from "@/lib/permissions";
import { Button, Dialog, DialogBody, Textarea, type DialogProps } from "@/components/ui";
import { useMembers } from "@/lib/api/reference";
import { useMe } from "@/lib/api/me";
import type { Tone } from "@/lib/api/core/types";
import { toneInk } from "@/lib/tone";
import { NotStated } from "@/components/patterns/table/cells";

/** Today (YYYY-MM-DD) in the workspace's zone; ticks once a minute so countdowns roll over at midnight. */
export function useToday(): string {
  const now = useNow(60_000);
  return dayKey(now);
}

/** Any of the permissions (bank writes: trade:write or finance:write). */
export function useAnyPermission(...perms: string[]): boolean {
  const { permissions } = usePermissions();
  return perms.some((p) => (permissions as readonly string[]).includes(p));
}

/** The API's stable code of a failed write (`number_taken`, `has_dependents`…), if any. */
export function errorCode(err: unknown): string | undefined {
  return err instanceof ApiError ? err.code : undefined;
}

/** A titled panel on a record page. */
export function Panel({ title, actions, children, className, bodyClassName, id, description }: { title: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string; id?: string; description?: ReactNode }) {
  return (
    <section aria-labelledby={id ? `${id}-title` : undefined} className={cn("min-w-0 rounded-card border border-hairline bg-panel shadow-raise", className)}>
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-2 border-b border-hairline px-4 py-2.5 md:px-5">
        <div className="min-w-0">
          <h2 id={id ? `${id}-title` : undefined} className="m-0 text-[14px] font-semibold tracking-[-0.005em] text-ink">
            {title}
          </h2>
          {description && <p className="m-0 mt-0.5 text-[12.5px] text-ink-4">{description}</p>}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-1.5">{actions}</div>}
      </header>
      <div className={cn("px-4 py-3.5 md:px-5", bodyClassName)}>{children}</div>
    </section>
  );
}

/** "in 12 days" / "3 days ago" in the tone of how close it is. */
export function DayCount({ days, tone, className }: { days: number | null; tone: Tone; className?: string }) {
  const t = useT("lc");
  if (days === null) return null;
  return <span className={cn("whitespace-nowrap text-[12px] tabular-nums", toneInk[tone], className)}>{days < 0 ? t("countdown.missed", { days: -days }) : t("countdown.days", { days })}</span>;
}

/** A dialog whose content is padded like every dialog body (the ui Dialog leaves padding to its caller). */
export function PaddedDialog({ children, bodyClassName, ...rest }: DialogProps & { bodyClassName?: string }) {
  return (
    <Dialog {...rest}>
      <DialogBody className={bodyClassName}>{children}</DialogBody>
    </Dialog>
  );
}

/** A person's name from their user id (workspace members, or "you"); null when unknown. */
export function usePersonName(): (userId: string | null | undefined) => string | null {
  const members = useMembers();
  const me = useMe();
  return (userId) => {
    if (!userId) return null;
    if (me.data && (me.data as { id?: string }).id === userId) return me.data.full_name ?? null;
    const items = (members.data as { items?: { user_id: string; full_name: string }[] } | undefined)?.items ?? [];
    return items.find((m) => m.user_id === userId)?.full_name ?? null;
  };
}

/** Ask for a reason before a move that needs one (cancel, refuse). */
export function ReasonDialog({
  open,
  onClose,
  title,
  description,
  label,
  confirmLabel,
  onConfirm,
  tone = "danger",
  required = true,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  label: string;
  confirmLabel: string;
  onConfirm: (reason: string) => Promise<unknown>;
  tone?: "danger" | "default";
  required?: boolean;
}) {
  const t = useT("common");
  const tl = useT("lc");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    if (required && !reason.trim()) {
      setError(tl("shared.reasonRequired"));
      return;
    }
    setBusy(true);
    try {
      await onConfirm(reason.trim());
      setReason("");
      onClose();
    } catch {
      /* the caller shows why */
    } finally {
      setBusy(false);
    }
  };
  return (
    <PaddedDialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      dismissible={!busy}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("actions.cancel")}
          </Button>
          <Button variant={tone === "danger" ? "dangerSolid" : "primary"} onClick={() => void submit()} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Textarea
        label={label}
        value={reason}
        required={required}
        error={error ?? undefined}
        onChange={(v) => {
          setReason(v);
          setError(null);
        }}
        rows={3}
                autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void submit();
        }}
      />
    </PaddedDialog>
  );
}

/** A thin utilisation bar (0–100 %), tone by how full it is. */
export function UsageBar({ pct, label, className }: { pct: number; label: string; className?: string }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const tone = pct >= 100 ? "bg-block" : pct >= 85 ? "bg-warn" : "bg-action";
  return (
    <span role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(clamped)} className={cn("block h-1.5 w-full overflow-hidden rounded-full bg-line", className)}>
      <span className={cn("block h-full rounded-full transition-[width] duration-300 ease-[var(--ease-out-expo)]", tone)} style={{ width: `${clamped}%` }} />
    </span>
  );
}

/** KeyValueList items with "Not stated" in the readable tone for missing values. */
export function filled<T extends { value: ReactNode }>(items: T[]): T[] {
  return items.map((it) => (it.value === null || it.value === undefined || it.value === "" ? { ...it, value: <NotStated /> } : it));
}
