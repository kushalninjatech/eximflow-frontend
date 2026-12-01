"use client";

import type { AgeingBucket, PaymentsSummary } from "@/lib/api/payments/legacy";
import { formatMoneyCompact } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Skeleton } from "@/components/ui/primitives";
import { BUCKET_VIS } from "./parts";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function Kpis({ summary }: { summary?: PaymentsSummary }) {
  if (!summary) {
    return (
      <div className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[94px] rounded-card" />)}
      </div>
    );
  }
  const s = summary;
  const kpis = [
    { label: "Outstanding", value: formatMoneyCompact(s.outstanding.amount), sub: `${plural(s.outstanding.invoices, "invoice")} · ${plural(s.outstanding.buyers, "buyer")}`, tone: "" },
    { label: "Overdue", value: formatMoneyCompact(s.overdue.amount), sub: `${plural(s.overdue.invoices, "invoice")} · oldest ${plural(s.overdue.oldest_days, "day")}`, tone: "text-block-ink" },
    { label: `Awaiting ${s.pack.certificate}`, value: String(s.awaiting_certificate.count), sub: `${s.pack.bank_advice} matched, not yet filed`, tone: "" },
    { label: "Incentives due", value: formatMoneyCompact(s.incentives_due.amount), sub: s.incentives_due.programs.join(", "), tone: "" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
      {kpis.map((k, i) => (
        <section key={k.label} aria-label={k.label} className="lift min-w-0 animate-up rounded-card border border-hairline px-4 py-3.5" style={{ animationDelay: `${i * 0.05}s` }}>
          <div className="text-[12.5px] text-ink-3">{k.label}</div>
          <div className={cn("mono mt-1.5 text-[22px] font-medium tracking-[-0.02em] md:text-[26px]", k.tone)}>{k.value}</div>
          <div className="mt-0.5 text-[12px] text-ink-4">{k.sub}</div>
        </section>
      ))}
    </div>
  );
}

export function Ageing({ summary, bucket, onBucket }: { summary?: PaymentsSummary; bucket: AgeingBucket | "all"; onBucket: (b: AgeingBucket | "all") => void }) {
  return (
    <section aria-label="Receivables ageing" className="flex animate-up flex-col gap-3 rounded-card border border-hairline p-4" style={{ animationDelay: "0.1s" }}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="m-0 text-[13px] font-semibold">Receivables ageing</h2>
        <span className="text-[12.5px] text-ink-4">Click a bucket to filter the invoices · {summary?.reporting_currency ?? "USD"} equivalent</span>
      </div>
      {!summary ? (
        <>
          <Skeleton className="h-3" />
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[74px] rounded-[10px]" />)}</div>
        </>
      ) : (
        <>
          <div className="flex h-3 gap-0.5 overflow-hidden rounded-md" aria-hidden="true">
            {summary.ageing.map((b) => (
              <span
                key={b.key}
                className={cn(BUCKET_VIS[b.key].bar, "transition-opacity", bucket !== "all" && bucket !== b.key && "opacity-30")}
                // layout only: bar width proportional to the bucket total
                style={{ flex: Math.max(Number(b.amount.amount) / 10_000, 0.4) }}
              />
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
            {summary.ageing.map((b) => {
              const on = bucket === b.key;
              return (
                <button
                  key={b.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onBucket(on ? "all" : b.key)}
                  className={cn("press rounded-[10px] border px-3 py-2.5 text-left text-ink", on ? "border-action bg-action-tint/60" : "border-hairline bg-white hover:bg-subtle")}
                >
                  <span className="flex items-center gap-1.5 text-[12px] text-ink-3">
                    <span className={cn("size-2 rounded-[2px]", BUCKET_VIS[b.key].swatch)} aria-hidden="true" />
                    {b.label}
                  </span>
                  <span className="mono mt-1 block text-[18px] font-medium">{formatMoneyCompact(b.amount)}</span>
                  <span className="text-[12px] text-ink-4">{b.count === 0 ? "none" : plural(b.count, "invoice")}</span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
