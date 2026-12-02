"use client";

// QUO-09 Convert to sales order — the buyer accepted: create the order (and optionally issue the proforma).
import { useRouter } from "next/navigation";
import { useState } from "react";
import { isApiError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, Checkbox, DateInput, Dialog, DialogBody, FileDrop, NumberInput, Segmented, Select, TextInput, useToast } from "@/components/ui";
import { uploadForm, useUploadFile } from "@/lib/api/files";
import { SALES_ROUTES, type Quotation } from "@/lib/api/sales";
import { acceptBody, acceptReadiness, convertDefaults, validateConvert, type ConvertForm } from "@/lib/api/quotations/logic";
import { useAcceptQuotation } from "@/lib/api/quotations";
import { CreditPanel } from "../credit-panel";
import { Amount, ProblemList, Qty, useSalesT, useSalesTx, useToday, ScrollX } from "../shared";

const METHODS = ["advance", "mixed", "lc_sight", "lc_usance", "cad", "dp", "da", "open_account"] as const;

export function ConvertDialog({ open, onClose, q }: { open: boolean; onClose: () => void; q: Quotation }) {
  const t = useSalesT();
  const tx = useSalesTx();
  const router = useRouter();
  const toast = useToast();
  const errorText = useErrorText();
  const today = useToday();
  const accept = useAcceptQuotation();
  const upload = useUploadFile();
  const [poFile, setPoFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<ConvertForm>(() => convertDefaults(q));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const readiness = acceptReadiness(q, today);
  const set = <K extends keyof ConvertForm>(k: K, v: ConvertForm[K]) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    const e = validateConvert(f, q);
    setErrors(e);
    if (Object.keys(e).length) return;
    setError(null);
    setBusy(true);
    try {
      const r = await accept.mutateAsync({ id: q.id, body: acceptBody(f), version: q.version });
      if (poFile) {
        // The order exists now: a failed upload must not undo it, so say so and carry on to the order.
        try {
          await upload.mutateAsync({ form: uploadForm({ type: "sales_order", id: r.sales_order.id }, poFile, t("order.buyerPoFile")) } as never);
        } catch (err) {
          toast(t("convert.poUploadFailed", { error: errorText(err) }), { tone: "warn" });
        }
      }
      toast(r.sales_order.pi_number ? t("convert.doneWithPi", { ref: r.sales_order.ref, pi: r.sales_order.pi_number }) : t("convert.done", { ref: r.sales_order.ref }), { tone: "ok" });
      onClose();
      router.push(SALES_ROUTES.order(r.sales_order.id));
    } catch (err) {
      if (isApiError(err, "validation") && err.fieldErrors) setErrors(err.fieldErrors as Record<string, string>);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title={t("convert.title", { ref: q.ref })}
      description={t("convert.description")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="primary" onClick={() => void submit()} loading={busy} disabled={!readiness.ready}>
            {f.issue_pi ? t("convert.createWithPi") : t("convert.create")}
          </Button>
        </>
      }
    >
      <DialogBody className="flex flex-col gap-4">
        {!readiness.ready && <ProblemList tone="block" problems={readiness.problems} />}
        <ScrollX label={t("fields.lines")} className="rounded-control border border-hairline">
          <table className="table-stack w-full min-w-[420px] border-collapse text-[12.5px]">
            <thead>
              <tr className="text-ink-4">
                <th className="px-3 py-2 text-start font-medium">{t("fields.description")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("fields.quantity")}</th>
                <th className="px-3 py-2 text-end font-medium">{t("fields.lineTotal")}</th>
              </tr>
            </thead>
            <tbody>
              {q.lines.map((l) => (
                <tr key={l.id} className="border-t border-line-soft">
                  <td data-stack="title" className="px-3 py-2">
                    {l.description}
                    {!l.product_id && <span className="ms-2 text-warn-ink">{t("convert.noProduct")}</span>}
                  </td>
                  <td data-label={t("fields.quantity")} className="px-3 py-2 text-end">
                    <Qty value={l.quantity} unit={l.unit} />
                  </td>
                  <td data-label={t("fields.lineTotal")} className="px-3 py-2 text-end">
                    <Amount amount={l.line_total} currency={q.currency} size="sm" />
                  </td>
                </tr>
              ))}
              <tr className="border-t border-line">
                <td data-stack="hide" className="px-3 py-2 font-medium" colSpan={2}>
                  {t("fields.total")} {q.incoterm ? `· ${q.incoterm} ${q.incoterm_place ?? ""}` : ""}
                </td>
                <td data-label={`${t("fields.total")}${q.incoterm ? ` · ${q.incoterm} ${q.incoterm_place ?? ""}` : ""}`} className="px-3 py-2 text-end font-semibold">
                  <Amount amount={q.total_amount} currency={q.currency} size="sm" />
                </td>
              </tr>
            </tbody>
          </table>
        </ScrollX>
        <FileDrop accept=".pdf,.png,.jpg,.jpeg" multiple={false} compact onFiles={(fs) => setPoFile(fs[0] ?? null)} title={poFile ? poFile.name : t("order.dropPo")} hint={t("order.dropPoHint")} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInput label={t("fields.buyerPo")} optional value={f.customer_po_number} onChange={(v) => set("customer_po_number", v)} placeholder={t("convert.poPlaceholder")} />
          <DateInput label={t("fields.buyerPoDate")} optional value={f.customer_po_date || null} onChange={(v) => set("customer_po_date", v ?? "")} max={today} error={errors.customer_po_date} />
          <Select label={t("fields.paymentMethod")} value={f.payment_method} onChange={(v) => set("payment_method", v as ConvertForm["payment_method"])} placeholder={t("convert.choose")} options={METHODS.map((m) => ({ value: m, label: tx(`paymentMethod.${m}`) }))} />
          <DateInput label={t("fields.latestShipDate")} optional value={f.latest_ship_date || null} onChange={(v) => set("latest_ship_date", v ?? "")} min={today} />
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[12.5px] font-medium text-ink-2">{t("fields.advance")}</span>
              <Segmented
                size="sm"
                label={t("fields.advance")}
                value={f.advance_mode}
                onChange={(m) => set("advance_mode", m)}
                items={[
                  { key: "none", label: t("convert.noAdvance") },
                  { key: "pct", label: "%" },
                  { key: "amount", label: q.currency },
                ]}
              />
            </div>
            {f.advance_mode === "pct" && <NumberInput label={t("fields.advance")} labelHidden value={f.advance_pct} onChange={(v) => set("advance_pct", v)} scale={2} min="0" max="100" suffix="%" error={errors.advance_pct} />}
            {f.advance_mode === "amount" && <NumberInput label={t("fields.advance")} labelHidden value={f.advance_amount} onChange={(v) => set("advance_amount", v)} min="0" suffix={q.currency} error={errors.advance_amount} />}
          </div>
        </div>
        <Checkbox checked={f.issue_pi} onChange={(v) => set("issue_pi", v)} label={t("convert.issuePi")} description={t("convert.issuePiHint")} />
        <CreditPanel partyId={q.customer_id} order={{ id: "", total_amount: q.total_amount, currency: q.currency }} />
        {error && (
          <p role="alert" className="m-0 text-[13px] text-block-ink">
            {error}
          </p>
        )}
      </DialogBody>
    </Dialog>
  );
}
