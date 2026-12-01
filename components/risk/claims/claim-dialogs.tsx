"use client";

// CLM-02 dialogs: record the agreement, record the settlement (payouts wait for a second person), record a
// recovery. Each runs the same rules as the server first, so problems show before anything is sent.
import { useEffect, useState, type ReactNode } from "react";
import { Button, Callout, DateInput, Dialog, DialogFooter, MoneyInput, Select, TextInput, Textarea } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import type { ClaimDetail, Money, RecoverySource, SettlementMethod } from "@/lib/api/claims";
import { METHODS_BY_DIRECTION, recoverableCap, recoveryIssues, settlementIssues, settlementNeedsApproval } from "@/lib/api/claims/logic";
import { compare } from "@/lib/api/risk/decimal";
import { formatMoney } from "@/lib/format";
import { fieldErrorsOf } from "../kit";

const todayIso = () => new Date().toISOString().slice(0, 10);

function Shell({ open, onClose, title, description, busy, confirmLabel, onConfirm, children, error }: { open: boolean; onClose: () => void; title: string; description?: ReactNode; busy: boolean; confirmLabel: string; onConfirm: () => void; children: ReactNode; error?: string | null }) {
  const t = useT("risk");
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      dismissible={!busy}
      footer={
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {t("kit.cancel")}
          </Button>
          <Button variant="primary" loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      }
    >
      <form
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm();
        }}
      >
        {children}
        {error && (
          <p role="alert" className="m-0 text-[12.5px] text-block-ink">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}

/** Enter the agreed amount, then move the claim to Agreed. */
export function AgreeDialog({ open, onClose, claim, onConfirm }: { open: boolean; onClose: () => void; claim: ClaimDetail; onConfirm: (agreed: Money) => Promise<unknown> }) {
  const t = useT("risk");
  const errorText = useErrorText();
  const start = claim.agreed ?? claim.survey?.assessed_loss ?? claim.assessed ?? claim.claimed;
  const [amount, setAmount] = useState<Money>(start);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open) {
      setAmount({ amount: start.amount, currency: claim.claimed.currency });
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open
  }, [open]);
  const submit = async () => {
    if (!amount.amount || Number(amount.amount) <= 0) return setError(t("claims.issues.transition.agreed_required"));
    if (compare(amount.amount, claim.claimed.amount) > 0) return setError(t("claims.issues.transition.agreed_above_claimed"));
    setBusy(true);
    setError(null);
    try {
      await onConfirm({ amount: amount.amount, currency: claim.claimed.currency });
      onClose();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell open={open} onClose={onClose} title={t("claims.agree.title")} description={t("claims.agree.body", { claimed: formatMoney(claim.claimed) })} busy={busy} confirmLabel={t("claims.actions.agree")} onConfirm={submit} error={error}>
      <MoneyInput label={t("claims.fields.agreed")} value={amount} onChange={setAmount} currencyLocked required />
    </Shell>
  );
}

/** Record how the claim was settled. Refunds and write-offs wait for a second person with claims:settle. */
export function SettleDialog({ open, onClose, claim, onConfirm }: { open: boolean; onClose: () => void; claim: ClaimDetail; onConfirm: (input: { method: SettlementMethod; amount: Money; settled_on: string; reference: string | null; note: string | null }) => Promise<unknown> }) {
  const t = useT("risk");
  const errorText = useErrorText();
  const methods = METHODS_BY_DIRECTION[claim.direction];
  const [method, setMethod] = useState<SettlementMethod>(methods[0]);
  const [date, setDate] = useState<string | null>(todayIso());
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const amount = claim.agreed ?? claim.claimed;
  useEffect(() => {
    if (open) {
      setMethod(claim.direction === "filed" && claim.counterparty.role === "insurer" ? "insurer_payment" : claim.direction === "filed" && claim.counterparty.role === "carrier" ? "carrier_payment" : methods[0]);
      setDate(todayIso());
      setReference("");
      setNote("");
      setErrors({});
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open
  }, [open]);
  const submit = async () => {
    const input = { method, amount, settled_on: date ?? "", reference: reference.trim() || null, note: note.trim() || null };
    const issues = settlementIssues(claim, input);
    if (issues.length) {
      setErrors(Object.fromEntries(issues.map((i) => [i.field, t(`claims.issues.settlement.${i.code}`)])));
      return;
    }
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      await onConfirm(input);
      onClose();
    } catch (err) {
      setErrors(fieldErrorsOf(err));
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  const needsApproval = settlementNeedsApproval(method);
  return (
    <Shell open={open} onClose={onClose} title={t("claims.settle.title")} description={t("claims.settle.body")} busy={busy} confirmLabel={needsApproval ? t("claims.settle.proposeAction") : t("claims.actions.settle")} onConfirm={submit} error={error}>
      <Select label={t("claims.settle.method")} value={method} onChange={(m) => setMethod(m as SettlementMethod)} options={methods.map((m) => ({ value: m, label: t(`claims.method.${m}`) }))} required error={errors.method} />
      <MoneyInput label={t("claims.settle.amount")} value={amount} onChange={() => undefined} currencyLocked disabled hint={t("claims.settle.amountHelp")} error={errors["amount.amount"] ?? errors.amount} />
      <div className="grid gap-4 sm:grid-cols-2">
        <DateInput label={t("claims.settle.date")} value={date} onChange={setDate} max={todayIso()} required error={errors.settled_on} />
        <TextInput label={t("claims.settle.reference")} value={reference} onChange={setReference} optional placeholder={method === "credit_note" ? t("claims.settle.referenceCreditNote") : undefined} />
      </div>
      <Textarea label={t("claims.settle.note")} value={note} onChange={setNote} rows={2} optional />
      {needsApproval && <Callout tone="info">{t("claims.payoutHelp")}</Callout>}
      {method === "credit_note" && <Callout tone="info">{t("claims.settle.creditNoteHelp")}</Callout>}
    </Shell>
  );
}

const SOURCES: RecoverySource[] = ["insurer", "carrier", "supplier", "other"];

export function RecoveryDialog({ open, onClose, claim, onConfirm }: { open: boolean; onClose: () => void; claim: ClaimDetail; onConfirm: (input: { source: RecoverySource; from_name: string; amount: Money; received_on: string; reference: string | null }) => Promise<unknown> }) {
  const t = useT("risk");
  const errorText = useErrorText();
  const [source, setSource] = useState<RecoverySource>("insurer");
  const [from, setFrom] = useState("");
  const [amount, setAmount] = useState<Money>({ amount: "", currency: claim.claimed.currency });
  const [date, setDate] = useState<string | null>(todayIso());
  const [reference, setReference] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cap = recoverableCap(claim);
  useEffect(() => {
    if (open) {
      setSource(claim.direction === "filed" ? (claim.counterparty.role === "carrier" ? "carrier" : "insurer") : "insurer");
      setFrom("");
      setAmount({ amount: "", currency: claim.claimed.currency });
      setDate(todayIso());
      setReference("");
      setErrors({});
      setError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reset on open
  }, [open]);
  const submit = async () => {
    const input = { source, from_name: from.trim(), amount, received_on: date ?? "", reference: reference.trim() || null };
    const issues = recoveryIssues(claim, input);
    const errs: Record<string, string> = Object.fromEntries(issues.map((i) => [i.field, t(`claims.issues.recovery.${i.code}`)]));
    if (!input.from_name) errs.from_name = t("claims.recovery.fromRequired");
    if (Object.keys(errs).length) {
      setErrors(errs);
      return;
    }
    setBusy(true);
    setErrors({});
    setError(null);
    try {
      await onConfirm(input);
      onClose();
    } catch (err) {
      setErrors(fieldErrorsOf(err));
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell
      open={open}
      onClose={onClose}
      title={t("claims.recovery.title")}
      description={cap ? t("claims.recovery.cap", { cap: formatMoney(cap), recovered: formatMoney(claim.recovered) }) : undefined}
      busy={busy}
      confirmLabel={t("claims.actions.addRecovery")}
      onConfirm={submit}
      error={error ?? errors.amount ?? null}
    >
      <div className="grid gap-4 sm:grid-cols-[160px_1fr]">
        <Select label={t("claims.recovery.source")} value={source} onChange={(s) => setSource(s as RecoverySource)} options={SOURCES.map((s) => ({ value: s, label: t(`claims.recoverySource.${s}`) }))} />
        <TextInput label={t("claims.recovery.from")} value={from} onChange={setFrom} required error={errors.from_name} />
      </div>
      <MoneyInput label={t("claims.recovery.amount")} value={amount} onChange={setAmount} currencyLocked required error={errors["amount.amount"] ?? errors["amount.currency"]} />
      <div className="grid gap-4 sm:grid-cols-2">
        <DateInput label={t("claims.recovery.date")} value={date} onChange={setDate} max={todayIso()} required error={errors.received_on} />
        <TextInput label={t("claims.settle.reference")} value={reference} onChange={setReference} optional />
      </div>
    </Shell>
  );
}
