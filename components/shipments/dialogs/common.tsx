"use client";

// Small pieces every shipment dialog shares: the error callout (server words when they're for people, a conflict
// note with "Reload" on a 412), and the footer with the primary action last.
import { useState, type ReactNode } from "react";
import { Button, Callout } from "@/components/ui";
import { isApiError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { useShipT } from "../i18n";

export function fieldErrorsOf(err: unknown): Record<string, string> {
  return isApiError(err, "validation") ? err.fieldErrors : {};
}

export function DialogError({ error, onReload, children }: { error: unknown; onReload?: () => void; children?: ReactNode }) {
  const t = useShipT();
  const text = useErrorText();
  if (!error) return null;
  const conflict = isApiError(error, "precondition_failed");
  return (
    <Callout tone={conflict ? "warn" : "block"} title={conflict ? t("dialogs.conflict") : undefined} action={conflict && onReload ? <Button size="sm" variant="secondary" onClick={onReload}>{t("dialogs.reload")}</Button> : undefined}>
      {conflict ? t("dialogs.conflictBody") : text(error)}
      {children}
    </Callout>
  );
}

export function DialogActions({ form, onCancel, primary, busy, disabled, tone = "primary", secondary }: { form: string; onCancel: () => void; primary: string; busy?: boolean; disabled?: boolean; tone?: "primary" | "dangerSolid"; secondary?: ReactNode }) {
  const t = useShipT();
  return (
    <>
      {secondary}
      <Button variant="ghost" onClick={onCancel} disabled={busy}>
        {t("dialogs.cancel")}
      </Button>
      <Button variant={tone} type="submit" form={form} loading={busy} disabled={disabled}>
        {primary}
      </Button>
    </>
  );
}

/**
 * Run `reset` when `key` becomes non-null or changes (a dialog opening, or opening on another record): React's
 * "adjust state while rendering" pattern, so the form starts fresh without an effect's extra render.
 */
export function useResetOnOpen(key: string | null, reset: () => void): void {
  const [last, setLast] = useState<string | null>(key);
  if (key !== last) {
    setLast(key);
    if (key !== null) reset();
  }
}
