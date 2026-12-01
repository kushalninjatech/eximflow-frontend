"use client";

import { useBilling, useMe } from "@/lib/api/settings";
import { formatDate, formatMoney } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Card, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { SectionHead } from "./form";

export function BillingTab() {
  const billing = useBilling();
  const me = useMe();
  const toast = useToast();
  const b = billing.data;
  const usedPct = b ? Math.min(100, Math.round((b.shipments_used / Math.max(1, b.shipments_included)) * 100)) : 0;

  return (
    <section className="flex flex-col gap-4">
      <SectionHead title="Plan & billing" />
      {billing.isError ? (
        <ErrorState error={billing.error} onRetry={() => billing.refetch()} />
      ) : !b ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-3.5">
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-[104px]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,240px),1fr))] gap-3.5">
            <Card className="border-ink/15 p-4">
              <div className="text-[12.5px] text-ink-4">Current plan</div>
              <div className="mt-1 text-[22px] font-semibold">{b.plan}</div>
              <div className="mono mt-0.5 text-[13px] text-ink-3">
                {formatMoney(b.price)} / month · renews {formatDate(b.renews_at, { day: "numeric", month: "short" }, "UTC")}
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[12.5px] text-ink-4">Active shipments this month</div>
              <div className="mono mt-1 text-[22px] font-medium">
                {b.shipments_used} <span className="text-[13px] text-ink-4">of {b.shipments_included}</span>
              </div>
              <div className="mt-2.5 h-1.5 overflow-hidden rounded-md bg-line-soft" role="meter" aria-valuemin={0} aria-valuemax={b.shipments_included} aria-valuenow={b.shipments_used} aria-label="Shipments used this month">
                <div className="h-1.5 rounded-md bg-action" style={{ width: `${usedPct}%` }} />
              </div>
            </Card>
            <Card className="p-4">
              <div className="text-[12.5px] text-ink-4">AI usage</div>
              <div className="mono mt-1 text-[22px] font-medium">Included</div>
              <div className="mt-0.5 text-[12.5px] text-ink-4">{b.ai_usage}</div>
            </Card>
          </div>
          <div className="overflow-hidden rounded-card border border-hairline">
            <h3 className="sr-only">Invoices</h3>
            <ul className="m-0 list-none p-0">
              {b.invoices.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-canvas px-4 py-2.5 text-[13px] first:border-t-0 hover:bg-subtle">
                  <span className="mono min-w-[110px]">{v.number}</span>
                  <span className="text-ink-3">{formatDate(v.issued_at, { day: "numeric", month: "short", year: "numeric" }, "UTC")}</span>
                  <span className="mono">{formatMoney(v.amount)}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-action max-md:h-11"
                    aria-label={`Email ${v.number} as PDF`}
                    onClick={() => toast(`${v.number} PDF sent to ${me.data?.email ?? "your email"}`)}
                  >
                    PDF
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}
