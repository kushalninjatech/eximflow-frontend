"use client";

import { useState } from "react";
import type { Tone } from "@/lib/api/core/types";
import { errorMessage } from "@/lib/api/core/errors";
import { useFileCertificate, useRealisation, type CountryPackCopy, type RealisationRow } from "@/lib/api/payments/legacy";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";

const NEXT_TONE: Record<Tone, string> = { ok: "text-ok-ink", warn: "text-warn-ink", block: "text-block-ink", info: "text-ink font-medium", neutral: "text-ink-3" };
const COLS = "grid-cols-[1.2fr_1.5fr_1fr_2.4fr_1.4fr]";

function Steps({ pack, completed }: { pack: CountryPackCopy; completed: number }) {
  return (
    <span className="flex items-center gap-1" role="img" aria-label={`${completed} of ${pack.stages.length} stages done${completed < pack.stages.length ? `, next: ${pack.stages[completed].label}` : ""}`}>
      {pack.stages.map((s, j) => (
        <span key={s.key} className="flex flex-1 flex-col gap-1" aria-hidden="true">
          <span className={cn("h-1 rounded-sm", j < completed ? "bg-ok" : j === completed ? "bg-[#f59e0b]" : "bg-[#ececE7]")} />
          <span className={cn("truncate text-[11px]", j < completed ? "text-ink-2" : "text-ink-5")}>{s.label}</span>
        </span>
      ))}
    </span>
  );
}

function FileDialog({ row, pack, onClose }: { row: RealisationRow; pack: CountryPackCopy; onClose: () => void }) {
  const file = useFileCertificate();
  const toast = useToast();
  const [confirmed, setConfirmed] = useState(!row.shortfall);
  return (
    <Dialog open onClose={onClose} title={`File ${pack.certificate} · ${row.invoice_number}`}>
      <div className="flex flex-col gap-3.5 px-5 py-4">
        <p className="m-0 text-[13px] leading-[1.5] text-ink-3">
          Drafted from the {pack.bank_advice} and the shipping bill for {row.buyer}. Check the details, then approve. It is filed with {pack.authority} only when you approve here.
        </p>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-card border border-hairline px-3.5 py-3 text-[13px]">
          <dt className="text-ink-4">Invoice</dt>
          <dd className="mono m-0">{row.invoice_number}</dd>
          <dt className="text-ink-4">Received</dt>
          <dd className="mono m-0">{formatMoney(row.received)}</dd>
          {row.filing_draft?.map((f) => (
            <div key={f.field} className="contents">
              <dt className="text-ink-4">{f.field}</dt>
              <dd className="m-0 min-w-0 break-words">{f.value}</dd>
            </div>
          ))}
        </dl>
        {row.shortfall && (
          <label className="flex items-start gap-2.5 rounded-control bg-warn-tint px-3 py-2.5 text-[13px] text-warn-ink">
            <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-action)]" />
            <span>The buyer paid {formatMoney(row.shortfall)} less. Confirm it is foreign bank charges, so the {pack.certificate} is filed for the amount realised.</span>
          </label>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Not now</Button>
          <Button
            variant="primary"
            disabled={!confirmed || file.isPending}
            onClick={() =>
              file.mutate(row.id, {
                onSuccess: () => {
                  onClose();
                  toast(`${pack.certificate} filed for ${row.invoice_number} · waiting on ${pack.authority}`);
                },
                onError: (e) => toast(errorMessage(e), { tone: "block" }),
              })
            }
          >
            {file.isPending ? "Filing…" : "Approve & file"}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export function RealisationTracker() {
  const q = useRealisation();
  const [filing, setFiling] = useState<RealisationRow | null>(null);
  const pack = q.data?.pack;
  return (
    <section aria-labelledby="realisation-h" className="animate-up overflow-hidden rounded-card border border-hairline" style={{ animationDelay: "0.25s" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
        <h2 id="realisation-h" className="m-0 text-[13px] font-semibold">Realisation tracker</h2>
        {pack && <span className="text-[12.5px] text-ink-4">{pack.stages.map((s) => s.description).join(" → ")}</span>}
      </div>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data || !pack ? (
        <div className="flex flex-col gap-2 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
      ) : q.data.items.length === 0 ? (
        <EmptyState title="Nothing to track yet">Payments you record show up here until the {pack.certificate} is issued.</EmptyState>
      ) : (
        <>
          <div className="hidden overflow-x-auto shell:block">
            <div className="min-w-[900px]" role="table" aria-label="Realisation tracker">
              <div role="row" className={cn("grid gap-3.5 bg-subtle px-4 py-[9px] text-[12px] text-ink-4", COLS)}>
                <span role="columnheader">Invoice</span>
                <span role="columnheader">Buyer</span>
                <span role="columnheader" className="text-right">Received</span>
                <span role="columnheader">Progress</span>
                <span role="columnheader">Next</span>
              </div>
              {q.data.items.map((r) => (
                <div role="row" key={r.id} className={cn("grid items-center gap-3.5 border-t border-canvas px-4 py-[11px] text-[13px] transition-colors hover:bg-subtle", COLS)}>
                  <span role="cell" className="mono text-[12.5px]">{r.invoice_number}</span>
                  <span role="cell" className="truncate">{r.buyer}</span>
                  <span role="cell" className="mono text-right">{formatMoney(r.received, { decimals: 0 })}</span>
                  <span role="cell"><Steps pack={pack} completed={r.completed} /></span>
                  <span role="cell" className="flex items-center justify-between gap-2">
                    <span className={cn("text-[12.5px]", NEXT_TONE[r.next.tone])}>{r.next.text}</span>
                    {r.can_file && (
                      <Button size="sm" variant="primary" className="h-[26px] px-[9px] text-[12px]" onClick={() => setFiling(r)}>
                        File {pack.certificate}
                      </Button>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <ul className="m-0 flex list-none flex-col p-0 shell:hidden">
            {q.data.items.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 border-t border-canvas px-4 py-3">
                <span className="flex justify-between gap-2">
                  <span className="mono text-[12.5px]">{r.invoice_number}</span>
                  <span className="mono">{formatMoney(r.received, { decimals: 0 })}</span>
                </span>
                <span className="text-[12.5px] text-ink-3">{r.buyer}</span>
                <Steps pack={pack} completed={r.completed} />
                <span className="flex items-center justify-between gap-2">
                  <span className={cn("text-[12.5px]", NEXT_TONE[r.next.tone])}>{r.next.text}</span>
                  {r.can_file && (
                    <Button size="sm" variant="primary" className="h-11" onClick={() => setFiling(r)}>
                      File {pack.certificate}
                    </Button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      {filing && pack && <FileDialog row={filing} pack={pack} onClose={() => setFiling(null)} />}
    </section>
  );
}
