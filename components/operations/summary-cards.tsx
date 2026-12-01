"use client";

import Link from "next/link";
import type { OperationsSummary } from "@/lib/api/operations/legacy";
import { useAiLine } from "@/lib/api/stream";
import { formatClock, formatDuration, formatMoneyCompact, formatTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { Card, Dot, Ring, Skeleton } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";

const cardClass = "lift flex animate-up flex-col gap-3 px-[18px] py-4";

function CutoffCard({ s }: { s: OperationsSummary }) {
  const now = useNow();
  const left = Date.parse(s.next_cutoff.at) - now;
  return (
    <Card className={cardClass} style={{ animationDelay: "0.05s" }} aria-label="Next hard cut-off">
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-ink-3">Next hard cut-off</span>
        <span className="size-2 animate-live rounded-full bg-block" aria-hidden="true" />
      </div>
      <div className="mono text-[34px] font-medium tracking-[-0.02em]" suppressHydrationWarning>
        {formatClock(left)}
      </div>
      <div className="text-[13px] text-ink-3">
        {s.next_cutoff.what} ·{" "}
        <Link href={`/shipments/${s.next_cutoff.shipment_id}`} className="mono">
          {s.next_cutoff.shipment_ref}
        </Link>
        {s.next_cutoff.carrier && <> · {s.next_cutoff.carrier}</>}
      </div>
      <div className="flex flex-col gap-1.5 border-t border-line-soft pt-2.5">
        {s.upcoming_cutoffs.map((c) => {
          const ms = Date.parse(c.at) - now;
          return (
            <div key={c.what + c.shipment_ref} className="flex justify-between text-[12.5px]">
              <span className="text-ink-2">
                {c.what} <span className="mono text-ink-5">{c.shipment_ref}</span>
              </span>
              <span className={cn("mono", ms < 24 * 3600e3 ? "text-block" : "text-warn")} suppressHydrationWarning>
                {formatDuration(ms)}
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}

function DocumentsCard({ s }: { s: OperationsSummary }) {
  const d = s.documents;
  return (
    <Card className={cardClass} style={{ animationDelay: "0.1s" }}>
      <span className="text-[13px] text-ink-3">Documents ready to ship</span>
      <div className="flex items-center gap-4">
        <Ring pct={d.ready_pct} label={`${d.ready_pct} percent of documents ready`} />
        <div className="flex flex-col gap-1.5 text-[13px]">
          <span><Dot tone="block" className="mr-2" />{d.blocking} blocking mismatches</span>
          <span><Dot tone="warn" className="mr-2 !bg-[#f59e0b]" />{d.awaited} awaited from others</span>
          <span><Dot tone="ok" className="mr-2" />{d.verified} verified</span>
        </div>
      </div>
      <Link href="/documents" className="mt-auto text-[13px] font-medium">Review mismatches →</Link>
    </Card>
  );
}

function MoneyCard({ s }: { s: OperationsSummary }) {
  const m = s.money;
  const max = Math.max(...m.weekly_trend);
  return (
    <Card className={cardClass} style={{ animationDelay: "0.15s" }}>
      <span className="text-[13px] text-ink-3">Money in motion</span>
      <div>
        <span className="mono text-[30px] font-medium tracking-[-0.02em]">{formatMoneyCompact(m.in_motion)}</span>{" "}
        <span className="text-[12.5px] font-medium text-ok-ink">+{formatMoneyCompact(m.this_week)} this week</span>
      </div>
      <div className="flex h-11 items-end gap-[5px]" aria-hidden="true">
        {m.weekly_trend.map((h, i) => (
          <span key={i} className={cn("flex-1 animate-up rounded-t-[3px]", i >= m.weekly_trend.length - 2 ? "bg-action" : "bg-[#dadDFB]")} style={{ height: `${(h / max) * 100}%`, animationDelay: `${0.2 + i * 0.03}s` }} />
        ))}
      </div>
      <div className="flex justify-between text-[12.5px] text-ink-3">
        <Link href="/payments" className="text-ink-3 hover:text-ink">{m.overdue_count} overdue · {formatMoneyCompact(m.overdue)}</Link>
        <span>Incentives due · {formatMoneyCompact(m.incentives_due)}</span>
      </div>
    </Card>
  );
}

function AiCard({ s }: { s: OperationsSummary }) {
  const line = useAiLine();
  return (
    <Card className={cn(cardClass, "gap-2.5 bg-gradient-to-b from-[#fbfaff] to-white")} style={{ animationDelay: "0.2s" }}>
      <div className="flex items-center justify-between">
        <span className="text-[13px] text-ink-3">AI at work</span>
        <Link href="/automations" className="flex items-center gap-1.5 text-[12px] text-ok hover:text-ok-ink">
          <span className="size-1.5 rounded-full bg-ok" />
          {s.ai.automations_on} automations on
        </Link>
      </div>
      <div className="ai-shimmer min-h-5 text-[13.5px] font-medium" aria-live="polite">{line ?? " "}</div>
      {s.ai.recent.map((f) => (
        <div key={f.text} className="flex gap-2 text-[12.5px] text-ink-3">
          <span className="text-ok">✓</span>
          <span className="flex-1">{f.text}</span>
          <span className="mono text-ink-5">{formatTime(f.at)}</span>
        </div>
      ))}
    </Card>
  );
}

export function SummaryCards({ summary }: { summary?: OperationsSummary }) {
  if (!summary) {
    return (
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3.5">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[196px] rounded-card" />)}
      </div>
    );
  }
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3.5">
      <CutoffCard s={summary} />
      <DocumentsCard s={summary} />
      <MoneyCard s={summary} />
      <AiCard s={summary} />
    </div>
  );
}
