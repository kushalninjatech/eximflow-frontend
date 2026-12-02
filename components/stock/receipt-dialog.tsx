"use client";

// GRN-01 Goods receipt
import { useMemo, useState } from "react";
import { Button, DateInput, Dialog, NumberInput, Select, TextInput, Textarea, useToast, unitLabel } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { checkReceiptLine, receiptDraft, receiptProgress, type GoodsReceiptLineIn } from "@/lib/api/stock";
import { useCreateGoodsReceipt, useGoodsReceipts, useWarehouses } from "@/lib/api/stock/hooks";
import { usePurchaseOrder, usePurchaseOrders } from "@/lib/api/purchasing/hooks";
import { issuesByField, useApiErrorText, useApiFieldErrors, useIssueText, useToday } from "@/components/products/shared";

const RECEIVABLE = ["issued", "acknowledged", "in_production", "ready", "dispatched"] as const;

interface LineForm extends GoodsReceiptLineIn {
  include: boolean;
}

/** Receive goods against a purchase order. Without `purchaseOrderId` the dialog first asks which order. */
export function ReceiptDialog({ purchaseOrderId, onClose, onDone }: { purchaseOrderId?: string | null; onClose: () => void; onDone?: (ref: string) => void }) {
  const t = useT("purchasing");
  const [poId, setPoId] = useState(purchaseOrderId ?? "");
  const open = usePurchaseOrders({ status: [...RECEIVABLE] }, { enabled: !purchaseOrderId });
  return (
    <Dialog open onClose={onClose} size="xl" title={t("grn.title")} description={t("grn.description")}>
      {!poId ? (
        <div className="flex flex-col gap-3 px-5 py-4">
          <Select
            label={t("grn.pickOrder")}
            value={poId}
            onChange={setPoId}
            options={open.items.map((p) => ({ value: p.id, label: `${p.ref} · ${p.supplier_name ?? ""}` }))}
            placeholder={open.query.isLoading ? t("common.loading") : t("grn.pickOrderPlaceholder")}
          />
          {!open.query.isLoading && open.items.length === 0 && <p className="m-0 text-[13px] text-ink-4">{t("grn.noOpenOrders")}</p>}
        </div>
      ) : (
        <ReceiptForm purchaseOrderId={poId} onClose={onClose} onDone={onDone} />
      )}
    </Dialog>
  );
}

function ReceiptForm({ purchaseOrderId, onClose, onDone }: { purchaseOrderId: string; onClose: () => void; onDone?: (ref: string) => void }) {
  const t = useT("purchasing");
  const issueText = useIssueText("purchasing");
  const errorText = useApiErrorText("purchasing");
  const fieldErrorsOf = useApiFieldErrors("purchasing");
  const toast = useToast();
  const today = useToday();
  const po = usePurchaseOrder(purchaseOrderId);
  const receipts = useGoodsReceipts({ purchase_order_id: purchaseOrderId });
  const warehouses = useWarehouses();
  const create = useCreateGoodsReceipt();
  const progress = useMemo(() => (po.data ? receiptProgress(po.data.lines, receipts.items) : []), [po.data, receipts.items]);
  const [warehouse, setWarehouse] = useState("");
  const [receivedOn, setReceivedOn] = useState(today);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<LineForm[] | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  const ready = po.data && !receipts.query.isLoading;
  if (ready && lines === null) {
    const draft = receiptDraft(progress);
    const byLine = new Map(draft.map((d) => [d.purchase_order_line_id, d]));
    setLines(po.data!.lines.map((l) => ({ ...(byLine.get(l.id) ?? { purchase_order_line_id: l.id, received_qty: "", accepted_qty: "", rejected_qty: "0" }), lot_no: "", include: byLine.has(l.id) })));
  }

  const included = (lines ?? []).map((l, i) => ({ l, i })).filter((x) => x.l.include);
  const issues = included.flatMap(({ l, i }) => {
    const p = progress.find((x) => x.purchase_order_line_id === l.purchase_order_line_id);
    return checkReceiptLine(l, { ordered: p?.ordered ?? "0", acceptedSoFar: p?.accepted ?? "0" }, i);
  });
  if (submitted && !warehouse) issues.push({ code: "warehouse_unknown", field: "warehouse_id" });
  if (receivedOn > today) issues.push({ code: "received_on_future", field: "received_on" });
  const errs = { ...issuesByField(issues, issueText), ...server };
  const show = (k: string) => (submitted ? errs[k] : undefined);
  const setLine = (i: number, patch: Partial<LineForm>) => setLines((ls) => ls!.map((l, j) => (j === i ? { ...l, ...patch } : l)));

  const submit = async () => {
    setSubmitted(true);
    setError(null);
    if (!warehouse || issues.length || !included.length || !po.data) {
      if (!included.length) setError(t("grn.nothingIncluded"));
      return;
    }
    try {
      const r = await create.mutateAsync({
        purchase_order_id: purchaseOrderId,
        warehouse_id: warehouse,
        received_on: receivedOn,
        notes: notes || null,
        lines: included.map(({ l }) => ({
          purchase_order_line_id: l.purchase_order_line_id,
          received_qty: l.received_qty,
          accepted_qty: l.accepted_qty,
          rejected_qty: l.rejected_qty || "0",
          rejection_reason: l.rejection_reason || null,
          lot_no: l.lot_no || null,
          batch_no: l.batch_no || null,
          mfg_date: l.mfg_date || null,
          expiry_date: l.expiry_date || null,
        })),
      });
      toast(t("grn.posted", { ref: r.ref }), { tone: "ok", description: t("grn.postedHint") });
      onDone?.(r.ref);
      onClose();
    } catch (err) {
      const fields = fieldErrorsOf(err);
      setServer(fields);
      setError(Object.keys(fields).length ? null : errorText(err));
    }
  };

  if (!ready || !lines) return <div className="m-5 h-48 rounded-card skeleton" aria-busy="true" />;
  const d = po.data!;

  return (
    <>
      <div className="flex flex-col gap-4 px-5 py-4">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
          <span className="mono text-ink-2">{d.ref}</span>·<span>{d.supplier_name}</span>
        </div>
        {!(RECEIVABLE as readonly string[]).includes(d.status) && (
          <p role="alert" className="m-0 rounded-control border border-block-line bg-block-tint px-3 py-2 text-[13px] text-block-ink">
            {issueText({ code: "po_not_receivable" })}
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Select label={t("grn.warehouse")} required value={warehouse} onChange={setWarehouse} options={(warehouses.data ?? []).map((w) => ({ value: w.id, label: `${w.name} · ${w.city}`, hint: w.kind === "factory" ? t("grn.factory") : undefined }))} placeholder={t("grn.pickWarehouse")} error={show("warehouse_id")} />
          <DateInput label={t("grn.receivedOn")} required value={receivedOn} onChange={(v) => setReceivedOn(v ?? today)} error={errs.received_on} />
          <Textarea label={t("grn.notes")} value={notes} onChange={setNotes} rows={1} optional />
        </div>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {lines.map((l, i) => {
            const pl = d.lines[i];
            const p = progress.find((x) => x.purchase_order_line_id === l.purchase_order_line_id);
            const f = (k: string) => show(`lines.${i}.${k}`);
            return (
              <li key={l.purchase_order_line_id} className={`rounded-card border px-3 py-3 ${l.include ? "border-line bg-panel" : "border-hairline bg-subtle"}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-w-0 items-center gap-2 text-[13.5px] font-medium text-ink">
                    <input type="checkbox" className="size-4 accent-[var(--color-action)]" checked={l.include} onChange={(e) => setLine(i, { include: e.target.checked })} />
                    <span className="mono text-[12px] text-ink-4">#{pl.line_no}</span>
                    <span className="truncate">{pl.description}</span>
                  </label>
                  <span className="mono tabular text-[12px] text-ink-4">{t("grn.progress", { ordered: p?.ordered ?? pl.quantity, accepted: p?.accepted ?? "0", unit: unitLabel(pl.unit) })}</span>
                </div>
                {l.include && (
                  <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4 wide:grid-cols-8">
                    <NumberInput label={t("grn.received")} value={l.received_qty} onChange={(v) => setLine(i, { received_qty: v, accepted_qty: l.rejected_qty && l.rejected_qty !== "0" ? l.accepted_qty : v })} scale={3} min="0" error={f("received_qty")} suffix={<span className="text-[11px] text-ink-4">{unitLabel(pl.unit)}</span>} />
                    <NumberInput label={t("grn.accepted")} value={l.accepted_qty} onChange={(v) => setLine(i, { accepted_qty: v })} scale={3} min="0" error={f("accepted_qty")} />
                    <NumberInput label={t("grn.rejected")} value={l.rejected_qty} onChange={(v) => setLine(i, { rejected_qty: v })} scale={3} min="0" error={f("rejected_qty")} />
                    <TextInput label={t("grn.rejectionReason")} value={l.rejection_reason ?? ""} onChange={(v) => setLine(i, { rejection_reason: v })} error={f("rejection_reason")} disabled={!l.rejected_qty || l.rejected_qty === "0"} />
                    <TextInput label={t("grn.lotNo")} mono value={l.lot_no ?? ""} onChange={(v) => setLine(i, { lot_no: v })} error={f("lot_no")} placeholder={t("grn.lotAuto")} />
                    <TextInput label={t("grn.batchNo")} mono value={l.batch_no ?? ""} onChange={(v) => setLine(i, { batch_no: v })} optional />
                    <DateInput label={t("grn.mfg")} value={l.mfg_date ?? ""} onChange={(v) => setLine(i, { mfg_date: v })} optional />
                    <DateInput label={t("grn.expiry")} value={l.expiry_date ?? ""} onChange={(v) => setLine(i, { expiry_date: v })} error={f("expiry_date")} optional />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="m-0 text-[12px] text-ink-4">{t("grn.tolerance")}</p>
        {error && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </div>
      <div className="sticky bottom-0 flex flex-wrap items-center justify-end gap-2 border-t border-hairline bg-subtle px-5 py-3 max-md:flex-col-reverse max-md:items-stretch">
        <Button variant="ghost" onClick={onClose}>
          {t("common.cancel")}
        </Button>
        <Button variant="primary" loading={create.isPending} onClick={() => void submit()}>
          {t("grn.post", { count: included.length })}
        </Button>
      </div>
    </>
  );
}
