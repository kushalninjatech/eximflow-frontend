"use client";

// INV-01 › New invoice: from a sales order (and its shipment); saved as a draft or issued at once.
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { CreateDrawer, type FieldSpec } from "@/components/patterns";
import { useCreateInvoice } from "@/lib/api/invoices";
import { useCustomers, useSalesOrdersToInvoice, useShipmentRefs } from "@/lib/api/payments";
import { moneyLabel, useMoneyT, useWorkspaceDay } from "../shared";

export function NewInvoiceDrawer({ open, onClose, salesOrderId }: { open: boolean; onClose: () => void; salesOrderId?: string | null }) {
  const t = useMoneyT();
  const router = useRouter();
  const { today } = useWorkspaceDay();
  const orders = useSalesOrdersToInvoice();
  const shipments = useShipmentRefs();
  const customers = useCustomers();
  const create = useCreateInvoice();

  const fields = useMemo<FieldSpec[]>(() => {
    const name = (id: string) => customers.data?.find((c) => c.id === id)?.name ?? "";
    return [
      {
        name: "sales_order_id",
        label: t("invoice.salesOrder"),
        type: "select",
        required: true,
        span: 2,
        options: (orders.data ?? []).map((o) => ({ value: o.id, label: `${o.ref} · ${name(o.customer_id)} · ${moneyLabel(o.total, o.currency)}` })),
      },
      {
        name: "kind",
        label: t("invoice.kindLabel"),
        type: "select",
        required: true,
        options: [
          { value: "commercial", label: t("invoice.kind.commercial") },
          { value: "proforma", label: t("invoice.kind.proforma") },
        ],
      },
      {
        name: "shipment_id",
        label: t("invoice.shipment"),
        type: "select",
        help: t("invoice.shipmentHelp"),
        options: (shipments.data ?? []).map((s) => ({ value: s.id, label: `${s.ref}${s.customer_name ? ` · ${s.customer_name}` : ""}` })),
        hidden: (v) => v.kind === "proforma",
      },
      { name: "amount", label: t("invoice.amountOptional"), type: "decimal", scale: 3, help: t("invoice.amountHelp") },
      { name: "issue_date", label: t("invoice.issueDate"), type: "date", required: true },
      { name: "payment_terms_days", label: t("invoice.termsLabel"), type: "number", min: "0", max: "365", unit: t("invoice.daysUnit"), help: t("invoice.termsHelp") },
      { name: "buyer_reference", label: t("invoice.buyerReference"), type: "text", maxLength: 80 },
      { name: "draft", label: t("invoice.saveAsDraft"), type: "checkbox", span: 2, help: t("invoice.saveAsDraftHelp") },
    ];
  }, [t, orders.data, shipments.data, customers.data]);

  return (
    <CreateDrawer
      open={open}
      onClose={onClose}
      noun={t("invoice.noun")}
      title={t("invoice.new")}
      addAnother={false}
      fields={fields}
      initial={{ sales_order_id: salesOrderId ?? "", kind: "commercial", issue_date: today, draft: true }}
      create={async (v) => {
        const inv = await create.mutateAsync({
          sales_order_id: String(v.sales_order_id),
          kind: (v.kind as "commercial" | "proforma") ?? "commercial",
          shipment_id: v.kind === "proforma" ? null : (v.shipment_id as string) || null,
          amount: (v.amount as string) || null,
          issue_date: (v.issue_date as string) || null,
          payment_terms_days: v.payment_terms_days ? Number(v.payment_terms_days) : null,
          buyer_reference: (v.buyer_reference as string) || null,
          draft: !!v.draft,
        });
        return { id: inv.id, ref: inv.ref ?? t("invoice.draft"), href: `/payments/invoices/${inv.id}` };
      }}
      onCreated={(r) => router.push(r.href ?? `/payments/invoices/${r.id}`)}
    />
  );
}
