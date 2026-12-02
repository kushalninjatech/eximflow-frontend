"use client";

/** AI-04 Reject (reason + optional reason code) and the batch approve confirmation. */
import { useEffect, useState } from "react";
import { CRITICAL_REASON_CODES, REJECT_REASON_CODES, type RejectReasonCode } from "@/lib/api/autonomy/catalogue";
import type { Approval } from "@/lib/api/approvals";
import type { BatchExclusion } from "@/lib/api/approvals/logic";
import { cn } from "@/lib/cn";
import { Button, Callout, Dialog, DialogBody, Kbd, Textarea } from "@/components/ui";
import { IconAlert, IconCheck } from "@/components/ui/icons";
import { useAiT } from "../shared";

export function RejectDialog({ approval, open, onClose, onReject, busy, error }: { approval: Approval | null; open: boolean; onClose: () => void; onReject: (reason: string, code: RejectReasonCode | null) => void; busy?: boolean; error?: string | null }) {
  const { t, tx } = useAiT();
  const [reason, setReason] = useState("");
  const [code, setCode] = useState<RejectReasonCode | null>(null);
  const [touched, setTouched] = useState(false);
  // Start clean each time it opens for an approval (adjusting state while rendering, not in an effect).
  const session = open ? (approval?.id ?? "") : null;
  const [seen, setSeen] = useState<string | null>(session);
  if (seen !== session) {
    setSeen(session);
    if (session !== null) {
      setReason("");
      setCode(null);
      setTouched(false);
    }
  }
  // The native dialog moves focus to its first control (Close) on showModal; R means "type the reason", so focus it.
  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => document.getElementById("reject-reason")?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);
  const trimmed = reason.trim();
  const invalid = !trimmed ? t("approvals.rejectDialog.required") : trimmed.length > 1000 ? t("approvals.rejectDialog.tooLong") : null;
  const submit = () => {
    setTouched(true);
    if (invalid || busy) return;
    onReject(trimmed, code);
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!busy}
      size="md"
      title={t("approvals.rejectDialog.title")}
      description={approval?.summary}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("approvals.rejectDialog.cancel")}
          </Button>
          <Button variant="dangerSolid" onClick={submit} loading={busy} iconEnd={<Kbd keys="mod+enter" tone="inverse" className="ms-1 max-md:hidden" />}>
            {t("approvals.rejectDialog.confirm")}
          </Button>
        </>
      }
    >
      <DialogBody>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            submit();
          }
        }}
        className="flex flex-col gap-4"
      >
        <Textarea id="reject-reason" label={t("approvals.rejectReason")} hint={t("approvals.rejectReasonHint")} value={reason} onChange={setReason} rows={3} maxLength={1000} autoFocus required error={touched ? (invalid ?? error ?? undefined) : (error ?? undefined)} />
        <fieldset className="m-0 border-0 p-0">
          <legend className="mb-2 p-0 text-[13px] font-medium text-ink-2">{t("approvals.rejectDialog.whatWasWrong")}</legend>
          <div className="flex flex-wrap gap-1.5">
            {REJECT_REASON_CODES.map((c) => {
              const on = code === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setCode(on ? null : c)}
                  className={cn("press inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-[12.5px] transition-colors max-md:h-11 pointer-coarse:h-11", on ? "border-ink bg-ink text-on-ink" : "border-line bg-panel text-ink-2 hover:border-ink-6")}
                >
                  {on && <IconCheck size={11} />}
                  {tx(`approvals.reasonCodes.${c}`)}
                </button>
              );
            })}
          </div>
        </fieldset>
        {code && CRITICAL_REASON_CODES.has(code) && (
          <Callout tone="warn" title={t("approvals.rejectDialog.criticalTitle")}>
            {t("approvals.rejectDialog.criticalBody")}
          </Callout>
        )}
      </form>
      </DialogBody>
    </Dialog>
  );
}

export function BatchDialog({ open, onClose, eligible, excluded, onConfirm, busy }: { open: boolean; onClose: () => void; eligible: Approval[]; excluded: { approval: Approval; reason: BatchExclusion }[]; onConfirm: () => void; busy?: boolean }) {
  const { t, tx } = useAiT();
  const byReason = excluded.reduce<Partial<Record<BatchExclusion, number>>>((m, e) => ({ ...m, [e.reason]: (m[e.reason] ?? 0) + 1 }), {});
  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!busy}
      size="md"
      title={t("approvals.batch.confirm", { count: eligible.length })}
      description={t("approvals.batch.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("approvals.rejectDialog.cancel")}
          </Button>
          <Button variant="primary" onClick={onConfirm} loading={busy} disabled={!eligible.length} icon={<IconCheck size={13} />}>
            {t("approvals.batch.action", { count: eligible.length })}
          </Button>
        </>
      }
    >
      <DialogBody>
      <ul className="m-0 flex max-h-[calc(var(--dvh)*0.44)] list-none flex-col divide-y divide-hairline overflow-y-auto rounded-control border border-hairline p-0">
        {eligible.map((a) => (
          <li key={a.id} className="flex items-start gap-2.5 px-3 py-2.5 text-[13px]">
            <IconCheck size={13} className="mt-0.5 shrink-0 text-ok-ink" />
            <span className="min-w-0">
              <span className="block text-ink">{a.summary}</span>
              <span className="block text-[12px] text-ink-4">{a.recipient.party_name ?? a.automation_name}</span>
            </span>
          </li>
        ))}
      </ul>
      {excluded.length > 0 && (
        <div className="mt-3 flex items-start gap-2 text-[12.5px] text-ink-3">
          <IconAlert size={13} className="mt-0.5 shrink-0 text-warn-ink" />
          <span>
            {t("approvals.batch.excluded", { count: excluded.length })}
            {": "}
            {(Object.keys(byReason) as BatchExclusion[]).map((r, i) => (
              <span key={r}>
                {i > 0 && ", "}
                {tx(`approvals.batch.exclusions.${r}`, { count: byReason[r] ?? 0 })}
              </span>
            ))}
          </span>
        </div>
      )}
      </DialogBody>
    </Dialog>
  );
}
