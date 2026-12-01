"use client";

import Link from "next/link";
import type { Money } from "@/lib/api/core/types";
import { useIncentives, type IncentiveProgram } from "@/lib/api/payments/legacy";
import { sumMoney } from "@/lib/api/payments/money";
import { formatMoneyCompact } from "@/lib/format";
import { AiMark, EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";

/** Incentive amounts read in lakhs like the design ("₹0.7L"); other currencies use the shared compact format. */
function formatIncentive(m: Money): string {
  const n = Number(m.amount);
  if (m.currency === "INR" && n >= 10_000 && n < 1e7) return `₹${(n / 1e5).toFixed(1).replace(/\.0$/, "")}L`;
  return formatMoneyCompact(m);
}

/** Exact totals per currency; different currencies are listed side by side, never added. */
export function totalsByCurrency(items: Money[]): Money[] {
  const currencies = [...new Set(items.map((m) => m.currency))];
  return currencies.map((c) => sumMoney(items.filter((m) => m.currency === c), c));
}

function ProgramCard({ p, i }: { p: IncentiveProgram; i: number }) {
  const parts = [
    { n: p.done.count, label: p.done.label, bar: "bg-ok" },
    { n: p.pending.count, label: p.pending.label, bar: "bg-[#f59e0b]" },
    { n: p.issues.count, label: p.issues.label, bar: "bg-block" },
  ].filter((x) => x.n > 0);
  return (
    <article aria-label={p.name} className="lift flex animate-up flex-col gap-2.5 rounded-card border border-hairline p-4" style={{ animationDelay: `${0.3 + i * 0.05}s` }}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="m-0 text-[14px] font-semibold">{p.name}</h3>
        <span className="mono text-[20px] font-medium">{formatIncentive(p.due)}</span>
      </div>
      <div className="text-[12.5px] text-ink-4">{p.how}</div>
      <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-[3px]" aria-hidden="true">
        {parts.map((x) => <span key={x.label} className={x.bar} style={{ flex: x.n }} />)}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-3">
        {parts.map((x) => <span key={x.label}>{x.n} {x.label}</span>)}
      </div>
      <div className="flex gap-2 rounded-control bg-subtle px-2.5 py-2 text-[12.5px]">
        <AiMark size={12} className="mt-[3px] rounded-[4px]" />
        <span className="text-ink-2">{p.note}</span>
      </div>
      {p.approval_id && (
        <Link href={`/approvals?id=${p.approval_id}`} className="mt-auto text-[12.5px] font-medium">
          Review the draft in Approvals →
        </Link>
      )}
    </article>
  );
}

export function Incentives() {
  const q = useIncentives();
  const programs = q.data?.programs ?? [];
  const bills = programs.reduce((n, p) => n + p.done.count + p.pending.count + p.issues.count, 0);
  const due = totalsByCurrency(programs.map((p) => p.due)).map(formatIncentive).join(" + ");
  return (
    <section aria-labelledby="incentives-h" className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="incentives-h" className="m-0 text-[13px] font-semibold">Incentive claims</h2>
        {q.data && <span className="text-[12.5px] text-ink-4">{due} due across {bills} shipping bills</span>}
      </div>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-[210px] rounded-card" />)}</div>
      ) : programs.length === 0 ? (
        <EmptyState title="No incentive claims">Claims show up here once shipping bills are filed.</EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(280px,100%),1fr))] gap-3">
            {programs.map((p, i) => <ProgramCard key={p.key} p={p} i={i} />)}
          </div>
          <p className="m-0 text-[12.5px] text-ink-4">{q.data.pack.incentives_note}</p>
        </>
      )}
    </section>
  );
}
