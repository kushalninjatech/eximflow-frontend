"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/api/core";
import { useOrder, useOrderDraft, type AnalysisField, type OrderAction, type OrderDetail } from "@/lib/api/orders";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/button";
import { IconClose, IconDoc } from "@/components/ui/icons";
import { AiMark, Confidence, ErrorState, Pill, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { formatAgo, formatMoneyExact, formatQuantity, toneColor } from "./format";

const CHANNEL_BADGE = {
  email: { label: "Email", cls: "bg-action-tint text-action" },
  whatsapp: { label: "WhatsApp", cls: "bg-[#DCFCE7] text-ok-ink" },
};

function RoundButton({ label, onClick, children, disabled }: { label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="press inline-flex size-8 shrink-0 items-center justify-center rounded-full border border-control bg-white text-ink-3 hover:bg-canvas max-shell:size-11"
    >
      {children}
    </button>
  );
}

function SourceCard({ o, now }: { o: OrderDetail; now: number }) {
  const ch = CHANNEL_BADGE[o.channel];
  return (
    <section aria-label={o.source.label} className="flex min-w-0 flex-[1_1_380px] flex-col gap-3 rounded-card border border-hairline p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[12px] text-ink-4">
            {o.source.label} · {formatAgo(o.source.received_at, now)}
          </div>
          <Link href={`/parties?id=${encodeURIComponent(o.party_id)}`} className="mt-0.5 block font-semibold text-ink hover:text-action">
            {o.customer}
          </Link>
        </div>
        <span className={cn("rounded px-[7px] py-0.5 text-[10.5px] font-semibold tracking-[0.02em]", ch.cls)}>{ch.label}</span>
      </div>
      <div className="whitespace-pre-line rounded-[10px] border border-line-soft bg-subtle px-3.5 py-3 text-[13.5px] leading-[1.6] text-[#2A3546]">{o.source.message}</div>
      {o.source.attachment && (
        <Link href="/documents" className="flex items-center gap-2 rounded-control border border-hairline px-2.5 py-2 text-[12.5px] text-ink-2 hover:bg-subtle hover:text-ink">
          <IconDoc size={14} />
          <span className="mono">
            {o.source.attachment.name} · {o.source.attachment.pages} pages
          </span>
        </Link>
      )}
    </section>
  );
}

function FieldCard({ f }: { f: AnalysisField }) {
  const [open, setOpen] = useState(false);
  const body = (
    <>
      <span className="flex justify-between gap-2 text-[11.5px] text-ink-4">
        <span>{f.label}</span>
        {f.gap ? <span className="mono text-warn-ink">missing</span> : f.confidence !== null && <Confidence value={f.confidence} className="text-[11.5px]" />}
      </span>
      <span className="mt-0.5 block text-[13px] text-ink">{f.value}</span>
    </>
  );
  const box = cn("block w-full rounded-control border px-2.5 py-2 text-left", f.gap ? "border-[#FCD9A8] bg-[#FFFAF0]" : "border-hairline bg-white");
  if (!f.evidence) return <div className={box}>{body}</div>;
  return (
    <div className={cn(box, "p-0")}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="block w-full rounded-control px-2.5 py-2 text-left hover:bg-subtle" title="Show evidence">
        {body}
      </button>
      {open && (
        <blockquote className="m-0 border-t border-line-soft px-2.5 py-2 text-[12px] text-ink-3">
          <span className="text-ink-2">“{f.evidence.quote}”</span>
          <span className="block text-ink-4">Evidence · {f.evidence.source_label}</span>
        </blockquote>
      )}
    </div>
  );
}

function QuotationTable({ o }: { o: OrderDetail }) {
  const q = o.analysis.quotation;
  if (!q) return null;
  return (
    <div className="overflow-hidden rounded-[10px] border border-hairline">
      <div className="flex flex-wrap justify-between gap-2 bg-subtle px-3 py-2 text-[12px] text-ink-4">
        <span>Suggested quotation</span>
        <span>{q.basis}</span>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[460px] border-collapse text-[12.5px]">
          <thead className="sr-only">
            <tr>
              <th scope="col">Line</th>
              <th scope="col">Quantity</th>
              <th scope="col">Unit price</th>
              <th scope="col">Amount</th>
            </tr>
          </thead>
          <tbody>
            {q.lines.map((l) => (
              <tr key={l.description} className="border-t border-canvas">
                <td className="w-[40%] px-3 py-2">{l.description}</td>
                <td className="mono px-3 py-2 text-right">{l.quantity ? formatQuantity(l.quantity) : ""}</td>
                <td className="mono px-3 py-2 text-right">{l.unit_price ? `${l.unit_price_note ? `${l.unit_price_note} ` : ""}${formatMoneyExact(l.unit_price)}` : ""}</td>
                <td className="mono px-3 py-2 text-right">{formatMoneyExact(l.amount)}</td>
              </tr>
            ))}
            <tr className="border-t border-canvas font-semibold">
              <td className="px-3 py-2" colSpan={3}>{q.total_label}</td>
              <td className="mono px-3 py-2 text-right">{formatMoneyExact(q.total)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Actions({ o }: { o: OrderDetail }) {
  const draft = useOrderDraft();
  const toast = useToast();
  const router = useRouter();
  const done = new Set(o.drafts.map((d) => d.action_key));
  const remaining = o.actions.filter((a) => !done.has(a.key));
  const run = (a: OrderAction) =>
    draft.mutate(
      { id: o.id, action: a },
      {
        onSuccess: (res) => toast(res.draft.text, { action: { label: "Review", onClick: () => router.push("/approvals") } }),
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );
  return (
    <div className="mt-auto flex flex-col gap-2.5">
      {o.drafts.length > 0 && (
        <div className="flex flex-wrap items-center gap-2.5">
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {o.drafts.map((d) => (
              <li key={d.id} className="text-[13px] font-medium text-ok-ink">✓ {d.text}</li>
            ))}
          </ul>
          <ButtonLink href="/approvals" variant="primary" className="max-shell:h-11">Review in Approvals →</ButtonLink>
        </div>
      )}
      {remaining.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {remaining.map((a, i) =>
            a.kind === "link" ? (
              <ButtonLink key={a.key} href={a.href} variant="secondary" className="max-shell:h-11">{a.label}</ButtonLink>
            ) : (
              <Button
                key={a.key}
                variant={i === 0 && o.drafts.length === 0 ? "primary" : "secondary"}
                onClick={() => run(a)}
                disabled={draft.isPending}
                className="max-shell:h-11"
              >
                {draft.isPending && draft.variables?.action.key === a.key ? "Drafting…" : a.label}
              </Button>
            ),
          )}
        </div>
      )}
      {o.drafts.length === 0 && remaining.some((a) => a.kind !== "link") && (
        <p className="m-0 text-[12px] text-ink-4">Drafts wait in Approvals. Nothing goes to the buyer until you approve it.</p>
      )}
    </div>
  );
}

function AnalysisCard({ o }: { o: OrderDetail }) {
  const a = o.analysis;
  const ai = a.kind === "requirement";
  const gaps = a.fields.filter((f) => f.gap).length;
  const inner = (
    <div className={cn("flex h-full flex-col gap-3.5 bg-white p-4", ai ? "rounded-[11px]" : "rounded-card border border-hairline")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2">
          {ai && <AiMark size={18} />}
          <h3 className="m-0 text-[14px] font-semibold">{a.title}</h3>
          {gaps > 0 && <Pill tone="warn">{gaps === 1 ? "1 gap surfaced" : `${gaps} gaps surfaced`}</Pill>}
        </span>
        <span className="mono text-[12px] text-ink-4">
          {o.ref}
          {o.previous_refs.length > 0 && <span className="text-ink-5"> · from {o.previous_refs.at(-1)}</span>}
        </span>
      </div>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-2">
        {a.fields.map((f) => <FieldCard key={f.key} f={f} />)}
      </div>
      <QuotationTable o={o} />
      {a.checks.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
          {a.checks.map((k) => (
            <li key={k.text} className="flex gap-2 text-[12.5px] text-ink-2">
              <span aria-hidden="true" className="mt-1.5 size-[7px] shrink-0 rounded-full" style={{ background: toneColor[k.tone] }} />
              <span>{k.text}</span>
            </li>
          ))}
        </ul>
      )}
      <Actions o={o} />
    </div>
  );
  return (
    <section aria-label={a.title} className={cn("min-w-0 flex-[1.4_1_460px]", ai && "rounded-card bg-ai-full p-px")}>
      {inner}
    </section>
  );
}

/** Side panel ("peek") over the board: original requirement, AI analysis, suggested quotation, actions. */
export function OrderPanel({ id, onClose, onPrev, onNext, now }: { id: string; onClose: () => void; onPrev?: () => void; onNext?: () => void; now: number }) {
  const q = useOrder(id);
  const o = q.data;
  const headRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    headRef.current?.focus();
  }, [id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <aside
      aria-label="Order details"
      className="fixed inset-0 z-[80] flex animate-up flex-col bg-white shadow-[-28px_0_56px_-28px_rgb(24_24_27/0.28)] shell:inset-y-2 shell:left-auto shell:right-2 shell:w-[min(660px,calc(100vw-248px))] shell:rounded-r-panel shell:border-l shell:border-line"
    >
      <div ref={headRef} tabIndex={-1} className="flex min-h-[52px] items-center gap-2.5 border-b border-line-soft px-[18px] py-3 outline-none">
        <span className="mono shrink-0 text-[12.5px] text-ink-4">{o?.ref ?? ""}</span>
        <h2 className="m-0 truncate text-[14px] font-semibold">{o?.customer ?? "Loading order"}</h2>
        <span className="ml-auto flex items-center gap-1.5">
          <RoundButton label="Previous order" onClick={() => onPrev?.()} disabled={!onPrev}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m18 15-6-6-6 6" /></svg>
          </RoundButton>
          <RoundButton label="Next order" onClick={() => onNext?.()} disabled={!onNext}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </RoundButton>
          <RoundButton label="Close" onClick={onClose}>
            <IconClose size={14} />
          </RoundButton>
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-[18px] max-shell:px-4">
        {q.isError ? (
          <ErrorState error={new Error(errorMessage(q.error))} onRetry={() => q.refetch()} />
        ) : !o ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-40 rounded-card" />
            <Skeleton className="h-72 rounded-card" />
          </div>
        ) : (
          <div className="flex flex-wrap gap-3.5">
            <SourceCard o={o} now={now} />
            <AnalysisCard o={o} />
          </div>
        )}
      </div>
    </aside>
  );
}
