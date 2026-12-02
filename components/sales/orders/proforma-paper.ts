/** The proforma invoice on paper (PI-01 live preview, PI-02 mock rendering) from the order and the editor's values. */
import { createElement } from "react";
import type { DocumentPaperProps } from "@/components/ui/documents";
import { formatDate } from "@/lib/format";
import { advanceAmount } from "@/lib/api/sales/pricing";
import type { SalesOrder } from "@/lib/api/sales";
import type { ProformaForm } from "@/lib/api/sales-orders";
import { directoryCountry } from "@/lib/api/sales/directory";
import type { SalesT } from "../shared";

export function proformaPaper(so: SalesOrder, form: ProformaForm, ctx: { t: SalesT; tx: (k: string) => string; company: { name?: string | null; country?: string | null } | undefined; piDate?: string | null }): DocumentPaperProps {
  const { t, tx } = ctx;
  const long = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });
  let advance: string | null = null;
  try {
    advance =
      form.advance_mode === "pct" && form.advance_pct && so.total_amount
        ? advanceAmount(so.total_amount, form.advance_pct, so.currency).toFixed(so.minor_units)
        : form.advance_mode === "amount" && form.advance_amount
          ? form.advance_amount
          : null;
  } catch {
    advance = null;
  }
  return {
    title: t("preview.proformaTitle"),
    number: so.pi_number ?? t("proforma.notIssued"),
    date: long(ctx.piDate ?? so.pi_date ?? so.updated_at),
    from: { name: ctx.company?.name ?? t("preview.yourCompany"), country: ctx.company?.country ?? undefined },
    to: { name: so.customer_name ?? "", country: directoryCountry(so.customer_id) ?? undefined, lines: so.customer_po_number ? [t("proforma.yourPo", { po: so.customer_po_number })] : undefined },
    meta: [
      { label: t("proforma.order"), value: so.ref },
      ...(so.incoterm ? [{ label: t("fields.incoterm"), value: `${so.incoterm} ${so.incoterm_place ?? ""}`.trim() }] : []),
      ...(form.payment_method ? [{ label: t("fields.paymentMethod"), value: tx(`paymentMethod.${form.payment_method}`) }] : []),
      ...(form.latest_ship_date ? [{ label: t("fields.latestShipDate"), value: long(form.latest_ship_date) }] : []),
      ...(form.partial_shipment_allowed !== null ? [{ label: t("fields.partialShipments"), value: form.partial_shipment_allowed ? t("common.allowed") : t("common.notAllowed") }] : []),
      ...(form.transhipment_allowed !== null ? [{ label: t("fields.transhipment"), value: form.transhipment_allowed ? t("common.allowed") : t("common.notAllowed") }] : []),
    ],
    currency: so.currency,
    lines: so.lines.map((l) => ({ key: l.id, description: l.description, detail: l.packing ?? undefined, quantity: l.quantity, unit: l.unit, price: l.unit_price ?? "—", amount: l.line_total ?? "—" })),
    totals: [
      { label: t("fields.subtotal"), amount: so.subtotal_amount ?? "—" },
      ...(so.freight_amount && Number(so.freight_amount) > 0 ? [{ label: t("fields.freight"), amount: so.freight_amount }] : []),
      ...(so.insurance_total && Number(so.insurance_total) > 0 ? [{ label: t("fields.insurance"), amount: so.insurance_total }] : []),
      { label: t("quotation.totalTerm", { incoterm: so.incoterm ?? "" }), amount: so.total_amount ?? "—", strong: true },
      ...(advance ? [{ label: form.advance_mode === "pct" ? t("proforma.advancePct", { pct: form.advance_pct }) : t("fields.advance"), amount: advance }] : []),
    ],
    // Notes keep their line breaks (the bank block is one field per line).
    notes: form.notes ? createElement("span", { className: "whitespace-pre-line" }, form.notes) : undefined,
    draft: !so.pi_number || so.proforma_document?.status !== "issued",
  };
}
