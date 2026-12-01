"use client";

import Link from "next/link";
import { useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { useRecordPayment, type InvoiceRow } from "@/lib/api/payments/legacy";
import { dueLabel } from "@/lib/api/payments/legacy/ageing";
import { compareMoney, isPositiveAmount } from "@/lib/api/payments/money";
import { formatDate, formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, Sheet } from "@/components/ui/overlay";
import { useToast } from "@/components/ui/toast";
import { BUCKET_VIS, fieldClass } from "./parts";

export function InvoiceSheet({ invoice, onClose, onRecord }: { invoice: InvoiceRow | null; onClose: () => void; onRecord: (r: InvoiceRow) => void }) {
  if (!invoice) return null;
  const r = invoice;
  const vis = BUCKET_VIS[r.bucket];
  const converted = r.amount.currency !== r.reporting_amount.currency;
  return (
    <Sheet open onClose={onClose} title={<span className="mono">{r.number}</span>} width={480}>
      <div className="flex flex-col gap-4 px-5 py-4">
        <div>
          <div className="text-[13px] text-ink-4">{r.buyer.name}</div>
          <div className="mono mt-1 text-[28px] font-medium tracking-[-0.02em]">{formatMoney(r.amount)}</div>
          {converted && r.fx && (
            <div className="mt-0.5 text-[12.5px] text-ink-4">
              ≈ {formatMoney(r.reporting_amount)} at {r.fx.rate} on {formatDate(r.fx.as_of)}
            </div>
          )}
          <div className={cn("mt-2 text-[13px] font-medium", vis.text)}>{dueLabel(r.due_at)}</div>
        </div>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2.5 rounded-card border border-hairline px-4 py-3 text-[13px]">
          <dt className="text-ink-4">Terms</dt>
          <dd className="m-0">{r.terms}</dd>
          <dt className="text-ink-4">Issued</dt>
          <dd className="m-0">{formatDate(r.issued_at, { day: "numeric", month: "short", year: "numeric" })}</dd>
          <dt className="text-ink-4">Due</dt>
          <dd className="m-0">{formatDate(r.due_at, { day: "numeric", month: "short", year: "numeric" })}</dd>
          <dt className="text-ink-4">Shipment</dt>
          <dd className="m-0"><Link href={`/shipments/${r.shipment_ref}`} className="mono">{r.shipment_ref}</Link></dd>
          <dt className="text-ink-4">Payment pattern</dt>
          <dd className="m-0">{r.buyer_pattern ?? "Not stated"}</dd>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => onRecord(r)}>Record payment</Button>
          <Link href={`/parties?id=${r.buyer.id}`} className="inline-flex h-8 items-center px-1 text-[13px] font-medium">Open {r.buyer.name.split(" ")[0]} in Parties</Link>
        </div>
      </div>
    </Sheet>
  );
}

/** "84600.0000" → "84600", "56255.5000" → "56255.5" for the input. */
function plainAmount(s: string): string {
  return s.includes(".") ? s.replace(/0+$/, "").replace(/\.$/, "") : s;
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function RecordPaymentDialog({ invoices, initialId, onClose }: { invoices: InvoiceRow[]; initialId?: string; onClose: () => void }) {
  const [id, setId] = useState(initialId ?? invoices[0]?.id ?? "");
  const inv = invoices.find((i) => i.id === id);
  const [amount, setAmount] = useState(inv ? plainAmount(inv.amount.amount) : "");
  const [date, setDate] = useState(today);
  const [reference, setReference] = useState("");
  const [touched, setTouched] = useState(false);
  const record = useRecordPayment();
  const toast = useToast();

  const clean = amount.replace(/,/g, "").trim();
  const error = !inv
    ? "Choose an invoice."
    : !isPositiveAmount(clean)
      ? "Enter the amount received, e.g. 84600 or 84600.50."
      : compareMoney({ amount: clean, currency: inv.amount.currency }, inv.amount) > 0
        ? `That is more than the ${formatMoney(inv.amount)} outstanding.`
        : !reference.trim()
          ? "Add the bank reference, so the bank advice can be matched."
          : null;

  return (
    <Dialog open onClose={onClose} title="Record payment">
      <form
        noValidate
        className="flex flex-col gap-3.5 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          setTouched(true);
          if (error || !inv) return;
          record.mutate(
            { invoice_id: inv.id, amount: { amount: clean, currency: inv.amount.currency }, received_on: date, reference: reference.trim() },
            {
              onSuccess: (res) => {
                onClose();
                toast(res.settled ? `Payment recorded · ${inv.number} is settled` : `Part payment recorded against ${inv.number}`);
              },
              onError: (err) => toast(errorMessage(err), { tone: "block" }),
            },
          );
        }}
      >
        <div className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          <label htmlFor="record-payment-invoice">Invoice</label>
          <Combobox
            id="record-payment-invoice"
            value={id}
            placeholder="Invoice number or buyer"
            options={invoices.map((i) => ({ value: i.id, label: `${i.number} · ${i.buyer.name}`, hint: formatMoney(i.amount), keywords: i.shipment_ref }))}
            onChange={(v) => {
              if (!v) return;
              setId(v);
              const next = invoices.find((i) => i.id === v);
              if (next) setAmount(plainAmount(next.amount.amount));
            }}
          />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            Amount received {inv && `(${inv.amount.currency})`}
            <input className={cn(fieldClass, "mono")} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={touched && !!error} />
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            Received on
            <input type="date" className={fieldClass} value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Bank reference
          <input className={fieldClass} value={reference} onChange={(e) => setReference(e.target.value)} placeholder="e.g. SWIFT / UTR number" />
        </label>
        {touched && error && <p role="alert" className="m-0 text-[12.5px] text-block-ink">{error}</p>}
        <p className="m-0 text-[12px] text-ink-4">This updates your books only. Nothing is sent to the buyer or the bank.</p>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={record.isPending}>{record.isPending ? "Recording…" : "Record payment"}</Button>
        </div>
      </form>
    </Dialog>
  );
}
