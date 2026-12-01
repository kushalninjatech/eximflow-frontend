"use client";

import type { OrdersKpis } from "@/lib/api/orders";
import { DAY } from "@/lib/api/core/mock";
import { Card, Skeleton } from "@/components/ui/primitives";
import { formatSums } from "./format";

const GRID = "grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]";

export function OrderKpis({ kpis, now }: { kpis?: OrdersKpis; now: number }) {
  if (!kpis) {
    return (
      <div className={GRID}>
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[92px] rounded-card" />)}
      </div>
    );
  }
  const k = kpis;
  const oldestDays = k.pos_waiting_for_pi.oldest_at ? Math.max(1, Math.floor((now - Date.parse(k.pos_waiting_for_pi.oldest_at)) / DAY)) : null;
  const wr = k.win_rate_90d;
  const items = [
    { label: "Open requirements", value: String(k.open_requirements.count), sub: `${k.open_requirements.read_by_ai_today} read by AI today` },
    {
      label: "Quotes out",
      value: String(k.quotes_out.count),
      sub: [formatSums(k.quotes_out.value), `${k.quotes_out.viewed_by_buyer} viewed by buyer`].filter(Boolean).join(" · "),
    },
    { label: "Win rate, 90 days", value: `${wr.pct}%`, sub: wr.pct >= wr.previous_pct ? `up from ${wr.previous_pct}%` : `down from ${wr.previous_pct}%` },
    {
      label: "POs waiting for PI",
      value: String(k.pos_waiting_for_pi.count),
      sub: oldestDays === null ? "None waiting" : `oldest ${oldestDays} ${oldestDays === 1 ? "day" : "days"}`,
    },
  ];
  return (
    <div className={GRID}>
      {items.map((it, i) => (
        <Card key={it.label} aria-label={it.label} className="lift min-w-0 animate-up px-4 py-3.5" style={{ animationDelay: `${i * 0.05}s` }}>
          <div className="text-[12.5px] text-ink-3">{it.label}</div>
          <div className="mono mt-1.5 text-[26px] font-medium tracking-[-0.02em]">{it.value}</div>
          <div className="mt-0.5 text-[12px] text-ink-4">{it.sub}</div>
        </Card>
      ))}
    </div>
  );
}
