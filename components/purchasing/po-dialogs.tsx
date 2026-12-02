"use client";

// PO-04 Record acknowledgement · PO-05 Record advance to supplier · issue confirmation
import { useState } from "react";
import { DraftWithAiButton } from "@/components/ai";
import { Button, Callout, DateInput, Dialog, NumberInput, Segmented, TextInput, Textarea, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { advanceIssue, advancesTotal, issueWarnings, minorUnits, type OutgoingPayment, type PurchaseOrderDetail } from "@/lib/api/purchasing";
import { useAcknowledgePurchaseOrder, useCreateSupplierPayment } from "@/lib/api/purchasing/hooks";
import { useApiErrorText, useApiFieldErrors, useIssueText, useToday } from "@/components/products/shared";
import { useMissingText } from "./po-lines";
import "@/components/products/ai-fixtures";

export function AcknowledgeDialog({ po, onClose }: { po: PurchaseOrderDetail; onClose: () => void }) {
  const t = useT("purchasing");
  const today = useToday();
  const errorText = useApiErrorText("purchasing");
  const toast = useToast();
  const ack = useAcknowledgePurchaseOrder(po.id);
  const [on, setOn] = useState(po.acknowledged_on ?? today);
  const [cargo, setCargo] = useState(po.cargo_ready_date ?? "");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const future = on > today;
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("ack.title", { ref: po.ref })}
      description={t("ack.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={ack.isPending}
            disabled={!on || future}
            onClick={async () => {
              setError(null);
              try {
                await ack.mutateAsync({ body: { acknowledged_on: on, cargo_ready_date: cargo || null, ...(note.trim() ? { notes: [po.notes, note.trim()].filter(Boolean).join("\n") } : {}) }, version: po.version });
                toast(t("ack.done", { ref: po.ref }), { tone: "ok" });
                onClose();
              } catch (err) {
                setError(errorText(err));
              }
            }}
          >
            {po.status === "issued" ? t("ack.confirmMove") : t("ack.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 px-5 py-4">
        <div className="flex justify-end">
          <DraftWithAiButton
            formKind="purchase_order_acknowledgement"
            feature="document_reading"
            size="sm"
            label={t("ack.readWithAi")}
            subject={{ type: "purchase_order", id: po.id }}
            current={{ acknowledged_on: on, cargo_ready_date: cargo }}
            onApply={(v) => {
              if (v.acknowledged_on) setOn(v.acknowledged_on);
              if (v.cargo_ready_date) setCargo(v.cargo_ready_date);
            }}
          />
        </div>
        <DateInput label={t("ack.confirmedOn")} required value={on} onChange={(v) => setOn(v ?? today)} error={future ? t("ack.notFuture") : undefined} />
        <DateInput label={t("ack.cargoReady")} value={cargo} onChange={(v) => setCargo(v ?? "")} hint={t("ack.cargoHint")} optional />
        <Textarea label={t("ack.note")} value={note} onChange={setNote} maxLength={500} optional />
        {error && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}

/** Issue a draft: shows what the API allows but the document would miss (prices, cargo-ready date). */
export function IssueDialog({ po, busy, onConfirm, onClose }: { po: PurchaseOrderDetail; busy: boolean; onConfirm: () => void; onClose: () => void }) {
  const t = useT("purchasing");
  const missingText = useMissingText();
  const warnings = issueWarnings(po);
  return (
    <Dialog
      open
      onClose={onClose}
      title={t("issue.title", { ref: po.ref })}
      description={t("issue.description", { supplier: po.supplier_name ?? "" })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" loading={busy} onClick={onConfirm}>
            {warnings.length ? t("issue.confirmAnyway") : t("issue.confirm")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 px-5 py-4">
        {warnings.length === 0 ? (
          <p className="m-0 text-[13.5px] text-ink-2">{t("issue.ready")}</p>
        ) : (
          warnings.map((w) => (
            <Callout key={w.code} tone="warn">
              {w.code === "pricing_incomplete" ? t("issue.pricing", { missing: missingText(po.pricing_missing) }) : t("issue.noCargo")}
            </Callout>
          ))
        )}
        <p className="m-0 text-[12.5px] text-ink-4">{t("issue.after")}</p>
      </div>
    </Dialog>
  );
}

export function AdvanceDialog({ po, payments, onClose }: { po: PurchaseOrderDetail; payments: OutgoingPayment[]; onClose: () => void }) {
  const t = useT("purchasing");
  const issueText = useIssueText("purchasing");
  const errorText = useApiErrorText("purchasing");
  const fieldErrorsOf = useApiFieldErrors("purchasing");
  const toast = useToast();
  const today = useToday();
  const create = useCreateSupplierPayment(po.id);
  const [mode, setMode] = useState<"request" | "record">("request");
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(today);
  const [reference, setReference] = useState("");
  const [wanted, setWanted] = useState("");
  const [notes, setNotes] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const counted = advancesTotal(payments, po.currency);
  const draft = { amount, currency: po.currency, paid_on: mode === "record" ? paidOn || null : null, reference: mode === "record" ? reference || null : null };
  const issue = advanceIssue(draft, po, counted);
  const future = mode === "record" && paidOn > today;
  const errs: Record<string, string> = { ...(issue ? { [issue.field ?? "amount"]: issueText(issue) } : {}), ...(future ? { paid_on: issueText({ code: "paid_on_future" }) } : {}), ...server };
  const show = (k: string) => (submitted || (k === "amount" && amount) ? errs[k] : undefined);

  return (
    <Dialog
      open
      onClose={onClose}
      title={t("advance.title", { ref: po.ref })}
      description={t("advance.description", { paid: counted, total: po.total_amount ?? "—", currency: po.currency })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="primary"
            loading={create.isPending}
            onClick={async () => {
              setSubmitted(true);
              setError(null);
              if (issue || future) return;
              try {
                const p = await create.mutateAsync({ kind: "advance", amount, currency: po.currency, paid_on: draft.paid_on, reference: draft.reference, notes: [wanted && mode === "request" ? t("advance.wantedNote", { date: wanted }) : null, notes || null].filter(Boolean).join(" · ") || null });
                toast(mode === "request" ? t("advance.requested", { ref: p.ref }) : t("advance.recorded", { ref: p.ref }), { tone: "ok", description: mode === "request" ? t("advance.requestedHint") : undefined });
                onClose();
              } catch (err) {
                const f = fieldErrorsOf(err);
                setServer(f);
                if (!Object.keys(f).length) setError(errorText(err));
              }
            }}
          >
            {mode === "request" ? t("advance.sendForApproval") : t("advance.record")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 px-5 py-4">
        <Segmented
          label={t("advance.mode")}
          value={mode}
          onChange={setMode}
          items={[
            { key: "request", label: t("advance.modeRequest") },
            { key: "record", label: t("advance.modeRecord") },
          ]}
        />
        <p className="m-0 text-[12.5px] text-ink-3">{mode === "request" ? t("advance.requestHint") : t("advance.recordHint")}</p>
        <NumberInput label={t("advance.amount", { currency: po.currency })} required value={amount} onChange={setAmount} scale={minorUnits(po.currency) ?? 2} min="0" error={show("amount")} suffix={<span className="text-[12px] text-ink-4">{po.currency}</span>} autoFocus />
        {mode === "request" ? (
          <DateInput label={t("advance.wanted")} value={wanted} onChange={(v) => setWanted(v ?? "")} optional />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            <DateInput label={t("advance.paidOn")} required value={paidOn} onChange={(v) => setPaidOn(v ?? "")} error={show("paid_on")} />
            <TextInput label={t("advance.reference")} required mono value={reference} onChange={setReference} error={show("reference")} placeholder={t("advance.referencePlaceholder")} />
          </div>
        )}
        <Textarea label={t("advance.notes")} value={notes} onChange={setNotes} maxLength={500} optional />
        {error && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
