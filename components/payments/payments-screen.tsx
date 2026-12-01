"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { useExportInvoices, useInvoices, usePaymentsSummary, type AgeingBucket, type InvoiceRow } from "@/lib/api/payments/legacy";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { Incentives } from "./incentives";
import { InvoiceSheet, RecordPaymentDialog } from "./invoice-dialogs";
import { InvoicesPanel } from "./invoices-panel";
import { RealisationTracker } from "./realisation";
import { Reminders } from "./reminders";
import { Ageing, Kpis } from "./summary";

export function PaymentsScreen() {
  const summary = usePaymentsSummary();
  // every open invoice, for the buyer filter and the record-payment picker
  const all = useInvoices({ bucket: "all", group_by: "buyer", include_empty: true });
  const allInvoices = all.data?.groups.flatMap((g) => g.items) ?? [];
  const buyers = all.data?.groups.map((g) => g.label) ?? [];

  const [bucket, setBucket] = useState<AgeingBucket | "all">("all");
  const [open, setOpen] = useState<InvoiceRow | null>(null);
  const [recording, setRecording] = useState<{ id?: string } | null>(null);
  const exporter = useExportInvoices();
  const toast = useToast();

  return (
    <>
      <PageHeader
        title="Payments"
        meta="Receivables, realisation and export incentives"
        actions={
          <>
            <Button
              className="max-md:hidden"
              disabled={exporter.isPending}
              onClick={() =>
                exporter.mutate(undefined, {
                  onSuccess: (r) => toast(`${r.count} open invoices exported to Tally`),
                  onError: (e) => toast(errorMessage(e), { tone: "block" }),
                })
              }
            >
              {exporter.isPending ? "Exporting…" : "Export to Tally"}
            </Button>
            <Button variant="primary" className="max-shell:h-11" disabled={!all.data} onClick={() => setRecording({})}>
              Record payment
            </Button>
          </>
        }
      />
      <PageBody>
        {summary.isError ? <ErrorState error={summary.error} onRetry={() => summary.refetch()} /> : <Kpis summary={summary.data} />}
        {!summary.isError && <Ageing summary={summary.data} bucket={bucket} onBucket={setBucket} />}
        <InvoicesPanel bucket={bucket} buyers={buyers} onOpen={setOpen} />
        <Reminders />
        <RealisationTracker />
        <Incentives />
      </PageBody>

      <InvoiceSheet
        invoice={open}
        onClose={() => setOpen(null)}
        onRecord={(r) => {
          setOpen(null);
          setRecording({ id: r.id });
        }}
      />
      {recording && allInvoices.length > 0 && <RecordPaymentDialog invoices={allInvoices} initialId={recording.id} onClose={() => setRecording(null)} />}
    </>
  );
}
