"use client";

// RCP-03 Allocate receipt — split a payment across the customer's open invoices, with bank-charge shortfalls.
import { useMemo, useState } from "react";
import { Confidence } from "@/components/ai";
import { Button, Callout, IconButton, IconCheck, IconClose, IconPlus, MoneyInput, Select, Skeleton, Tag } from "@/components/ui";
import { useInvoiceList, type Invoice } from "@/lib/api/invoices";
import * as D from "@/lib/api/payments/decimal";
import { leftAfter, useAllocatePayment, usePaymentSuggestions, type PaymentDetail, type Suggestion } from "@/lib/api/receipts";
import { cn } from "@/lib/cn";
import { useErrorText } from "@/lib/i18n/errors";
import { moneyLabel, Dialog, Amount, Meter, useMoneyT } from "../shared";

interface Line {
  key: string;
  invoice_id: string;
  amount: string;
  bank_charges: string;
}

let seq = 0;
const newLine = (p: Partial<Line> = {}): Line => ({ key: `l${++seq}`, invoice_id: "", amount: "", bank_charges: "", ...p });

export function AllocateDialog({ payment, open, onClose, onDone }: { payment: PaymentDetail; open: boolean; onClose: () => void; onDone?: () => void }) {
  const t = useMoneyT();
  const errorText = useErrorText();
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [chosen, setChosen] = useState<number | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setLines([newLine()]);
      setChosen(null);
      setError(null);
    }
  }
  const suggestions = usePaymentSuggestions(open ? payment.id : null);
  const invoices = useInvoiceList({ status: ["open", "partially_paid"], customer_id: payment.payer_party_id ?? undefined, limit: 100 }, { enabled: open });
  const allocate = useAllocatePayment();

  const byId = useMemo(() => new Map(invoices.items.map((i) => [i.id, i])), [invoices.items]);
  const left = D.roundMoney(D.sub(payment.amount, payment.allocated_amount), payment.currency);
  const after = leftAfter({ ...payment, bank_charges: payment.bank_charges }, lines.filter((l) => l.invoice_id).map((l) => ({ amount: l.amount || "0" })));
  const usedPct = D.isPositive(left) ? 100 - Number(D.share(D.max(after, "0"), left, 1)) : 100;

  const lineProblem = (l: Line): string | null => {
    if (!l.invoice_id) return null;
    const inv = byId.get(l.invoice_id);
    if (!inv) return null;
    if (l.amount && !D.fitsMinorUnit(l.amount, payment.currency)) return t("rules.allocation_currency", { currency: payment.currency });
    if (inv.currency === payment.currency && l.amount && inv.outstanding_amount) {
      const total = D.add(l.amount, l.bank_charges || "0");
      if (D.gt(total, inv.outstanding_amount)) return t("rules.allocation_exceeds_invoice", { invoice: inv.ref ?? "" });
    }
    return null;
  };
  const used = lines.filter((l) => l.invoice_id && l.amount && D.isPositiveAmount(l.amount));
  const dupe = new Set<string>();
  const hasDupe = used.some((l) => (dupe.has(l.invoice_id) ? true : (dupe.add(l.invoice_id), false)));
  const overPayment = D.isNegative(after);
  const blocking = hasDupe ? t("rules.allocation_duplicate_invoice") : overPayment ? t("rules.allocation_exceeds_payment") : lines.map(lineProblem).find(Boolean) ?? null;

  const apply = (s: Suggestion, i: number) => {
    setChosen(i);
    setLines(s.lines.map((l) => newLine({ invoice_id: l.invoice_id, amount: l.amount, bank_charges: D.isZero(l.bank_charges) ? "" : l.bank_charges })));
    setError(null);
  };

  async function confirm() {
    if (!used.length || blocking) return;
    const s = chosen !== null ? suggestions.data?.suggestions[chosen] : null;
    try {
      await allocate.mutateAsync({
        id: payment.id,
        version: payment.version,
        body: { confidence: s?.confidence ?? null, lines: used.map((l) => ({ invoice_id: l.invoice_id, amount: l.amount, bank_charges: l.bank_charges || "0" })) },
      });
      onDone?.();
      onClose();
    } catch (e) {
      setError(errorText(e));
    }
  }

  const invoiceOptions = (current: string) =>
    invoices.items.map((i) => ({
      value: i.id,
      label: i.ref ?? t("invoice.draft"),
      hint: moneyLabel(i.outstanding_amount, i.currency),
      description: i.customer_name ?? undefined,
      disabled: i.id !== current && lines.some((l) => l.invoice_id === i.id),
    }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="xl"
      dismissible={!allocate.isPending}
      title={t("allocate.title")}
      description={t("allocate.description", { payer: payment.payer_name ?? payment.remitter_text ?? t("receipt.unknownPayer") })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={confirm} loading={allocate.isPending} disabled={!used.length || !!blocking}>
            {t("allocate.confirmCount", { count: used.length })}
          </Button>
        </>
      }
    >
      <div className="grid gap-5 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Suggestions */}
        <section aria-labelledby="alloc-sugg" className="flex min-w-0 flex-col gap-2">
          <h3 id="alloc-sugg" className="eyebrow m-0">
            {t("allocate.suggestions")}
          </h3>
          {suggestions.isLoading ? (
            <>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </>
          ) : (suggestions.data?.suggestions.length ?? 0) === 0 ? (
            <p className="m-0 rounded-card border border-dashed border-line p-4 text-[13px] text-ink-4">{t("allocate.noSuggestions")}</p>
          ) : (
            suggestions.data!.suggestions.slice(0, showAll ? undefined : 3).map((s, i) => (
              <article key={i} className={cn("rounded-card border p-3 transition-colors", chosen === i ? "border-action/50 bg-action-tint" : "border-line-soft bg-panel")}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13.5px] font-semibold">{s.kind_label}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-4">
                      <Confidence value={Number(s.confidence)} />
                      {s.auto_apply_eligible && <Tag>{t("allocate.autoEligible")}</Tag>}
                    </div>
                  </div>
                  <Button size="sm" variant={chosen === i ? "ghost" : i === 0 && chosen === null ? "action" : "secondary"} icon={chosen === i ? <IconCheck size={14} /> : undefined} onClick={() => apply(s, i)} disabled={!s.allocatable}>
                    {chosen === i ? t("allocate.applied") : t("allocate.apply")}
                  </Button>
                </div>
                <ul className="m-0 mt-2 flex list-none flex-col gap-1 p-0 text-[12.5px]">
                  {s.lines.map((l) => (
                    <li key={l.invoice_id} className="flex items-center justify-between gap-2">
                      <span className="mono text-ink-3">{l.invoice_ref}</span>
                      <Amount amount={l.amount} currency={payment.currency} className="text-[12.5px]" />
                    </li>
                  ))}
                </ul>
                {(s.reasons.length > 0 || s.warnings.length > 0) && (
                  <ul className="m-0 mt-2 flex list-none flex-col gap-0.5 p-0 text-[12px]">
                    {s.reasons.map((r) => (
                      <li key={r.code} className="text-ink-4">
                        {r.label}
                      </li>
                    ))}
                    {s.warnings.map((w) => (
                      <li key={w.code} className="text-warn-ink">
                        {w.label}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            ))
          )}
          {(suggestions.data?.suggestions.length ?? 0) > 3 && !showAll && (
            <Button variant="link" size="sm" className="self-start" onClick={() => setShowAll(true)}>
              {t("allocate.showMore", { count: suggestions.data!.suggestions.length - 3 })}
            </Button>
          )}
        </section>

        {/* Allocation lines */}
        <section aria-labelledby="alloc-lines" className="flex min-w-0 flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <h3 id="alloc-lines" className="eyebrow m-0">
              {t("allocate.lines")}
            </h3>
            <span className="text-[12px] text-ink-4">
              {t("allocate.onPayment")} <Amount amount={left} currency={payment.currency} className="text-[12px] font-medium" />
            </span>
          </div>
          <ol className="m-0 flex list-none flex-col gap-2 p-0">
            {lines.map((l, idx) => {
              const inv = byId.get(l.invoice_id) as Invoice | undefined;
              const p = lineProblem(l);
              return (
                <li key={l.key} className="rounded-card border border-line-soft bg-panel p-3">
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                    <Select
                      label={t("allocate.invoice", { n: idx + 1 })}
                      value={l.invoice_id}
                      onChange={(v) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, invoice_id: v, amount: x.amount || (byId.get(v)?.currency === payment.currency ? D.min(byId.get(v)?.outstanding_amount ?? "0", D.max(after, "0")) : "") } : x)))}
                      options={invoiceOptions(l.invoice_id)}
                      placeholder={invoices.query.isLoading ? t("common.loading") : t("allocate.chooseInvoice")}
                    />
                    <IconButton label={t("allocate.removeLine")} icon={<IconClose size={14} />} className="mt-6" onClick={() => setLines((ls) => (ls.length > 1 ? ls.filter((x) => x.key !== l.key) : [newLine()]))} />
                  </div>
                  {inv && (
                    <div className="mt-1 text-[12px] text-ink-4">
                      {t("allocate.outstanding")} <Amount amount={inv.outstanding_amount} currency={inv.currency} visible={inv.amounts_visible} className="text-[12px]" />
                      {inv.currency !== payment.currency && <span className="ms-1 text-warn-ink">· {t("allocate.otherCurrency", { from: payment.currency, to: inv.currency })}</span>}
                    </div>
                  )}
                  <div className="mt-2 grid grid-cols-2 gap-2 max-sm:grid-cols-1">
                    <MoneyInput label={t("allocate.amount")} currencyLocked value={{ amount: l.amount, currency: payment.currency }} onChange={(m) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, amount: m.amount } : x)))} />
                    <MoneyInput
                      label={t("allocate.charges")}
                      optional
                      currencyLocked
                      value={{ amount: l.bank_charges, currency: inv?.currency ?? payment.currency }}
                      onChange={(m) => setLines((ls) => ls.map((x) => (x.key === l.key ? { ...x, bank_charges: m.amount } : x)))}
                      hint={t("allocate.chargesHint")}
                    />
                  </div>
                  {p && (
                    <p role="alert" className="m-0 mt-2 text-[12.5px] text-block-ink">
                      {p}
                    </p>
                  )}
                </li>
              );
            })}
          </ol>
          <Button variant="dashed" icon={<IconPlus size={14} />} onClick={() => setLines((ls) => [...ls, newLine()])}>
            {t("allocate.addLine")}
          </Button>
          <div className="sticky bottom-0 -mx-1 rounded-card border border-line-soft bg-panel/95 p-3 backdrop-blur max-md:-mx-0">
            <div className="flex items-center justify-between gap-2 text-[13px]">
              <span className="text-ink-3">{t("allocate.leftLabel")}</span>
              <Amount amount={after} currency={payment.currency} className={cn("font-semibold", overPayment && "text-block-ink")} />
            </div>
            <Meter className="mt-2" pct={usedPct} tone={overPayment ? "block" : D.isZero(after) ? "ok" : "info"} label={t("allocate.leftLabel")} />
          </div>
          {(blocking || error) && <Callout tone="block">{error ?? blocking}</Callout>}
        </section>
      </div>
    </Dialog>
  );
}
