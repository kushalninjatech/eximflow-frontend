"use client";

/**
 * A reason, kept on the record and in the audit log: ENQ-04 Mark lost, cancel an enquiry or order,
 * reject a quotation. Chips for the common reasons plus free text; the confirm button names the outcome.
 * `useReasonPrompt()` turns the dialog into a promise for board drops (resolve = reason, reject = cancelled).
 */
import { useCallback, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, Dialog, DialogBody, Textarea } from "@/components/ui";
import { useSalesT } from "./shared";

export interface ReasonRequest {
  title: ReactNode;
  description?: ReactNode;
  /** Common reasons, offered as chips. */
  reasons?: string[];
  confirmLabel: string;
  tone?: "danger" | "default";
  /** Label of the free-text box ("Note", "Reason"). */
  noteLabel?: string;
}

export function ReasonDialog({ open, onClose, request, onConfirm }: { open: boolean; onClose: () => void; request: ReasonRequest; onConfirm: (reason: string) => Promise<unknown> | void }) {
  const t = useSalesT();
  const errorText = useErrorText();
  const [chip, setChip] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const reasons = request.reasons ?? [];
  const reason = [chip, note.trim()].filter(Boolean).join(" — ");

  const confirm = async () => {
    if (!reason) {
      setError(t("reason.required"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason);
      setChip(null);
      setNote("");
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
      title={request.title}
      description={request.description}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant={request.tone === "danger" ? "dangerSolid" : "primary"} onClick={() => void confirm()} loading={busy} disabled={!reason}>
            {request.confirmLabel}
          </Button>
        </>
      }
    >
      <DialogBody className="flex flex-col gap-4">
        {reasons.length > 0 && (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-[12.5px] font-medium text-ink-2">{t("reason.pick")}</legend>
            <div className="flex flex-wrap gap-1.5">
              {reasons.map((r) => (
                <button
                  key={r}
                  type="button"
                  aria-pressed={chip === r}
                  onClick={() => setChip(chip === r ? null : r)}
                  className={cn(
                    "press inline-flex min-h-8 items-center rounded-full border px-3 text-[12.5px] transition-colors max-md:min-h-11",
                    chip === r ? "border-ink bg-ink text-on-ink" : "border-line bg-panel text-ink-2 hover:border-ink-5 hover:text-ink",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </fieldset>
        )}
        <Textarea
          label={request.noteLabel ?? (reasons.length ? t("reason.note") : t("reason.label"))}
          optional={reasons.length > 0}
          value={note}
          onChange={setNote}
          maxLength={500}
          rows={3}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void confirm();
            }
          }}
        />
        {error && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </DialogBody>
    </Dialog>
  );
}

/** `const ask = useReasonPrompt(); const reason = await ask({ title, confirmLabel })` + render `ask.dialog`. */
export function useReasonPrompt() {
  const [req, setReq] = useState<ReasonRequest | null>(null);
  const pending = useRef<{ resolve: (r: string) => void; reject: (e: unknown) => void } | null>(null);
  const ask = useCallback(
    (r: ReasonRequest) =>
      new Promise<string>((resolve, reject) => {
        pending.current = { resolve, reject };
        setReq(r);
      }),
    [],
  );
  const dialog = req ? (
    <ReasonDialog
      open
      request={req}
      onClose={() => {
        setReq(null);
        const p = pending.current;
        pending.current = null;
        p?.reject(new CancelledError());
      }}
      onConfirm={(reason) => {
        const p = pending.current;
        pending.current = null;
        setReq(null);
        p?.resolve(reason);
      }}
    />
  ) : null;
  return { ask, dialog };
}

/** The person closed a prompt; callers treat it as "nothing happened" (no error toast). */
export class CancelledError extends Error {
  constructor() {
    super("cancelled");
    this.name = "CancelledError";
  }
}
