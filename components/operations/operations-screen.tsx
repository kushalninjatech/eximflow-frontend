"use client";

import Link from "next/link";
import { useState } from "react";
import { useOperationsShipments, useOperationsSummary, type OperationsView } from "@/lib/api/operations";
import { demoUser } from "@/lib/auth/session";
import { formatLongDate, greeting } from "@/lib/format";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { ButtonLink } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/primitives";
import { SummaryCards } from "@/components/operations/summary-cards";
import { ShipmentsTable } from "@/components/operations/shipments-table";

export function OperationsScreen() {
  const [view, setView] = useState<OperationsView>("attention");
  const summary = useOperationsSummary();
  const rows = useOperationsShipments(view);
  const s = summary.data;

  return (
    <>
      <PageHeader
        title="Operations"
        crumbs={[{ label: "Operations" }, { label: "Overview" }]}
        actions={
          <>
            <ButtonLink href="/onboarding?step=import" variant="secondary" className="max-md:hidden">Import from Excel / Tally</ButtonLink>
            <ButtonLink href="/shipments?new=1" variant="primary">New shipment</ButtonLink>
          </>
        }
      />
      <PageBody className="gap-[22px]">
        <div className="flex animate-up flex-wrap items-end justify-between gap-4">
          <div>
            <div className="text-[13px] text-ink-4" suppressHydrationWarning>{formatLongDate()}</div>
            <h1 className="m-0 mt-1 text-[28px] font-semibold tracking-[-0.025em]" suppressHydrationWarning>
              {greeting()}, {demoUser.name.split(" ")[0]}
            </h1>
          </div>
          {s && (
            <div className="rounded-card bg-ai-full p-px">
              <div className="flex items-center gap-3.5 rounded-[11px] bg-white py-2.5 pl-3.5 pr-3">
                <span className="flex" aria-hidden="true">
                  <span className="size-[22px] rounded-full border-2 border-white bg-gradient-to-br from-ai-cyan to-ai-blue" />
                  <span className="-ml-[7px] size-[22px] rounded-full border-2 border-white bg-gradient-to-br from-ai-blue to-ai-coral" />
                  <span className="-ml-[7px] size-[22px] rounded-full border-2 border-white bg-gradient-to-br from-ai-coral to-[#10b981]" />
                </span>
                <span className="text-[13.5px]">
                  <strong className="font-semibold">{s.overnight.tasks_done} tasks done overnight.</strong>{" "}
                  <span className="text-ink-3">{s.overnight.decisions_pending} decisions need you.</span>
                </span>
                <ButtonLink href="/approvals" variant="primary" size="sm" className="h-[30px]">Review</ButtonLink>
              </div>
            </div>
          )}
        </div>

        {summary.isError ? <ErrorState error={summary.error} onRetry={() => summary.refetch()} /> : <SummaryCards summary={s} />}

        {rows.isError ? (
          <ErrorState error={rows.error} onRetry={() => rows.refetch()} />
        ) : (
          <ShipmentsTable rows={rows.data?.items} loading={rows.isLoading} views={s?.views ?? []} view={view} onView={setView} />
        )}
        <p className="m-0 text-[12.5px] text-ink-4">
          Showing the shipments that need a person. <Link href="/shipments">See all shipments</Link>
        </p>
      </PageBody>
    </>
  );
}

