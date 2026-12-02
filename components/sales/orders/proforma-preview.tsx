"use client";

// PI-02 Proforma preview — the PI on letterhead (print module's layout in http mode); download, send with undo.
import { useState } from "react";
import { useMe } from "@/lib/api/me";
import { SALES_ROUTES } from "@/lib/api/sales";
import { proformaForm, useSalesOrder } from "@/lib/api/sales-orders";
import { SalesDocumentPreview } from "../document-preview";
import { ProformaSendDialog } from "./proforma-send-dialog";
import { proformaPaper } from "./proforma-paper";
import { useSalesAccess, useSalesT, useSalesTx } from "../shared";

export function ProformaPreviewScreen({ id }: { id: string }) {
  const t = useSalesT();
  const tx = useSalesTx();
  const access = useSalesAccess();
  const me = useMe();
  const order = useSalesOrder(id);
  const so = order.data;
  const [sending, setSending] = useState(false);
  const tenant = me.data?.tenant;

  return (
    <>
      <SalesDocumentPreview
        screen="PI-02"
        title={t("titles.proformaPreview")}
        subtitle={so ? `${so.pi_number ?? so.ref}${so.customer_name ? ` · ${so.customer_name}` : ""}` : undefined}
        backHref={SALES_ROUTES.proforma(id)}
        loading={order.isLoading}
        error={order.error}
        onRetry={() => order.refetch()}
        request={{ type: "PI", sales_order_id: id }}
        generatedDocumentId={so?.proforma_document?.generated_document_id ?? null}
        downloadName={`${so?.pi_number ?? "proforma"}.pdf`}
        send={so ? { label: t("actions.sendProforma"), onClick: () => setSending(true), hidden: !access.canWrite, disabledReason: so.pi_number ? null : t("proforma.issueFirst") } : undefined}
        paper={so ? proformaPaper(so, proformaForm(so), { t, tx, company: tenant ? { name: tenant.name, country: tenant.country } : undefined }) : null}
      />
      {so && sending && <ProformaSendDialog open onClose={() => setSending(false)} so={so} />}
    </>
  );
}
