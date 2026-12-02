"use client";

// DOC-06 Finalise and DOC-07 Revise.
// Finalise locks the version: it lists the records it is attached to and what changes (status → Issued, the
// approval waiting for it closes), and refuses — with the rules named — while a blocking finding is open.
// Revise makes the next version of a finalised generated document with a reason; the old one stays read-only.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/core/errors";
import { Button, Dialog, RefChip, Textarea } from "@/components/ui";
import { IconAlert, IconCheckCircle, IconLock } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useFinalizeDocument, useRecordBrief, useReviseDocument, type DocumentRead } from "@/lib/api/documents";
import { validateRevisionReason, type Guard } from "@/lib/api/documents/logic";
import { guardText, useDocT, useErrorCopy } from "./shared";

type Doc = Pick<DocumentRead, "id" | "version" | "shipment_id" | "sales_order_id" | "purchase_order_id" | "quotation_id" | "source" | "doc_number">;

export function FinalizeDialog({ doc, title, guard, onClose, onDone, onShowFindings }: { doc: Doc; title: string; guard: Guard; onClose: () => void; onDone?: () => void; onShowFindings?: () => void }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const finalize = useFinalizeDocument(doc.id);
  const shipment = useRecordBrief("shipment", doc.shipment_id);
  const order = useRecordBrief("sales_order", doc.sales_order_id);
  const po = useRecordBrief("purchase_order", doc.purchase_order_id);
  const [error, setError] = useState<{ text: string; rules: string[] } | null>(null);
  const refused = guardText(t, guard);
  const linked = [shipment.data, order.data, po.data].filter(Boolean);

  const run = async () => {
    setError(null);
    try {
      const res = await finalize.mutateAsync();
      toast(t("finalize.done", { title }), { tone: "ok", description: res.closed_approval_ids?.length ? t("finalize.closedApprovals", { count: res.closed_approval_ids.length }) : undefined });
      onDone?.();
      onClose();
    } catch (e) {
      const rules = isApiError(e) ? ((e.problem.details?.blocking_rules as string[] | undefined) ?? []) : [];
      setError({ text: errorText(e), rules });
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      dismissible={!finalize.isPending}
      title={t("finalize.title", { title })}
      description={t("finalize.description")}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={finalize.isPending}>
            {t("finalize.keepDraft")}
          </Button>
          <Button variant="primary" icon={<IconLock size={14} />} onClick={run} loading={finalize.isPending} disabled={!!refused}>
            {t("finalize.confirm", { number: doc.doc_number ?? title })}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 px-5 py-4 text-[13.5px] text-ink-2">
        {refused ? (
          <div role="alert" className="flex flex-col gap-2 rounded-card border border-block-line bg-block-tint px-3.5 py-3 text-block-ink">
            <span className="flex items-center gap-2 font-medium">
              <IconAlert size={14} />
              {t("finalize.refused")}
            </span>
            <span className="leading-5">{refused}</span>
            {onShowFindings && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShowFindings();
                }}
                className="self-start font-medium text-action hover:underline"
              >
                {t("finalize.showFindings")}
              </button>
            )}
          </div>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {[t("finalize.effects.lock"), doc.source === "generated" ? t("finalize.effects.issued") : t("finalize.effects.approved"), t("finalize.effects.approval"), t("finalize.effects.revise")].map((line) => (
              <li key={line} className="flex items-start gap-2 leading-5">
                <IconCheckCircle size={14} className="mt-[3px] shrink-0 text-ok" />
                {line}
              </li>
            ))}
          </ul>
        )}
        {linked.length > 0 && (
          <div className="flex flex-col gap-1.5">
            <span className="eyebrow">{t("finalize.attached")}</span>
            <div className="flex flex-wrap gap-2">
              {linked.map((r) => (
                <span key={r!.id} className="inline-flex items-center gap-2 text-[13px] text-ink-3">
                  <RefChip value={r!.ref} size="sm" />
                  {r!.party_name}
                </span>
              ))}
            </div>
          </div>
        )}
        {error && (
          <div role="alert" className="rounded-control border border-block-line bg-block-tint px-3 py-2 text-[13px] text-block-ink">
            {error.text}
            {error.rules.length > 0 && <span className="mt-1 block">{t("guards.blocking_open", { rules: error.rules.join(", ") })}</span>}
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function ReviseDialog({ doc, title, onClose }: { doc: Doc; title: string; onClose: () => void }) {
  const t = useDocT();
  const toast = useToast();
  const router = useRouter();
  const errorText = useErrorCopy();
  const revise = useReviseDocument(doc.id);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = validateRevisionReason(reason);

  const run = async () => {
    setTouched(true);
    if (problem) return;
    setError(null);
    try {
      const rev = await revise.mutateAsync(reason.trim());
      toast(t("revise.done", { title, version: rev.document.version }), {
        tone: "ok",
        description: rev.dropped_overrides.length ? t("revise.dropped", { list: rev.dropped_overrides.join(", ") }) : undefined,
        duration: rev.dropped_overrides.length ? 9000 : undefined,
      });
      onClose();
      router.push(`/documents/${rev.document.id}/edit`);
    } catch (e) {
      setError(errorText(e));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="md"
      dismissible={!revise.isPending}
      title={t("revise.title", { title, version: doc.version + 1 })}
      description={t("revise.description", { version: doc.version })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={revise.isPending}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={run} loading={revise.isPending}>
            {t("revise.confirm", { version: doc.version + 1 })}
          </Button>
        </>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-3 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <Textarea
          label={t("revise.reason")}
          value={reason}
          onChange={setReason}
          rows={3}
          required
          autoFocus
          maxLength={1000}
          placeholder={t("revise.placeholder")}
          error={touched && problem ? t("revise.reasonRequired") : undefined}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void run();
            }
          }}
        />
        <p className="m-0 text-[12.5px] leading-[18px] text-ink-4">{t("revise.note")}</p>
        {error && (
          <p role="alert" className="m-0 rounded-control border border-block-line bg-block-tint px-3 py-2 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
