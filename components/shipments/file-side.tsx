"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent, type ReactNode } from "react";
import { useShipmentRequirements, type DocStatus, type ShipmentDetail } from "@/lib/api/shipments/legacy";
import { formatClock, formatDate, formatDuration, formatMoney, formatTime } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { AiMark, ErrorState, Skeleton } from "@/components/ui/primitives";

const DOC: Record<DocStatus, { dot: string; text: string; label: string }> = {
  verified: { dot: "bg-ok", text: "text-ok-ink", label: "Verified" },
  awaited: { dot: "bg-[#f59e0b]", text: "text-warn-ink", label: "Awaited" },
  mismatch: { dot: "bg-block", text: "text-block-ink", label: "Mismatch" },
  todo: { dot: "bg-ink-6", text: "text-ink-4", label: "To do" },
};

const card = "animate-up overflow-hidden rounded-card border border-hairline";

export function DocumentsCard({ file }: { file: ShipmentDetail }) {
  const q = useShipmentRequirements(file.id);
  return (
    <section aria-label="Documents" className={cn(card, "[animation-delay:0.2s]")}>
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-[18px] pb-2 pt-3.5">
        <h2 className="m-0 text-[15px] font-semibold">
          Documents{" "}
          {q.data && (
            <span className="mono text-[13px] font-normal text-ink-4">
              {q.data.verified}/{q.data.total} verified
            </span>
          )}
        </h2>
        {q.data && <span className="text-[12px] text-ink-4">Rule pack · {q.data.rule_pack}</span>}
      </div>
      {q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : !q.data ? (
        <div className="flex flex-col gap-2 px-[18px] pb-4">
          {[0, 1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-7" />
          ))}
        </div>
      ) : (
        <div className="pb-2">
          {q.data.groups.map((g) => (
            <div key={g.name} className="px-[18px] pb-2 pt-1.5">
              <h3 className="m-0 mb-1 mt-1 text-[11.5px] font-medium text-ink-4">{g.name}</h3>
              <ul className="m-0 list-none p-0">
                {g.docs.map((d) => {
                  const s = DOC[d.status];
                  const body = (
                    <>
                      <span className={cn("size-[7px] shrink-0 rounded-full", s.dot)} aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate">{d.name}</span>
                        {d.note && <span className={cn("block text-[12px]", d.status === "mismatch" ? "text-block-ink" : "text-ink-4")}>{d.note}</span>}
                      </span>
                      <span className="shrink-0 text-[11.5px] text-ink-4">{d.owner}</span>
                      <span className={cn("min-w-[72px] shrink-0 text-right text-[12px] font-medium", s.text)}>{s.label}</span>
                    </>
                  );
                  const cls = "-mx-2 flex min-h-8 items-center gap-2.5 rounded-[7px] px-2 py-1.5 text-[13px] text-ink max-md:min-h-11";
                  return (
                    <li key={d.key}>
                      {d.document_id ? (
                        <Link href={`/documents/${d.document_id}`} className={cn(cls, "transition-colors hover:bg-subtle hover:text-ink")}>
                          {body}
                        </Link>
                      ) : (
                        <div className={cls}>{body}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function CutoffsCard({ file }: { file: ShipmentDetail }) {
  const now = useNow(1000);
  const open = file.cutoffs.filter((c) => !c.done);
  const done = file.cutoffs.filter((c) => c.done);
  return (
    <section aria-label="Cut-offs" className={cn(card, "[animation-delay:0.22s]")}>
      <div className="flex items-center justify-between px-[18px] pb-1.5 pt-3.5">
        <h2 className="m-0 text-[15px] font-semibold">Cut-offs</h2>
        {open.some((c) => Date.parse(c.at) - now < 24 * 3600e3 && Date.parse(c.at) > now) && <span className="size-2 animate-live rounded-full bg-block" aria-hidden="true" />}
      </div>
      <ul className="m-0 list-none px-[18px] pb-3 pt-0">
        {[...open, ...done].map((c) => {
          const left = Date.parse(c.at) - now;
          const soon = !c.done && left > 0 && left < 48 * 3600e3;
          return (
            <li key={c.key} className="flex items-center justify-between gap-3 border-t border-canvas py-2 text-[13px] first:border-t-0">
              <span className={cn(c.done ? "text-ink-4" : "text-ink")}>
                {c.what}
                <span className="block text-[12px] text-ink-4" suppressHydrationWarning>
                  {formatDate(c.at, { weekday: "short", day: "2-digit", month: "short" })} · {formatTime(c.at)}
                </span>
              </span>
              <span
                className={cn("mono shrink-0 text-right", c.done ? "text-[12.5px] text-ok-ink" : left < 0 ? "text-[12.5px] text-block" : soon ? (left < 24 * 3600e3 ? "text-[15px] text-block" : "text-[15px] text-warn") : "text-[12.5px] text-ink-3")}
                suppressHydrationWarning
              >
                {c.done ? "Done" : left < 0 ? formatDuration(left) : soon ? formatClock(left) : `in ${formatDuration(left)}`}
              </span>
            </li>
          );
        })}
        {file.cutoffs.length === 0 && <li className="py-2 text-[13px] text-ink-4">No cut-offs for this shipment.</li>}
      </ul>
    </section>
  );
}

export function ApprovalsCard({ file }: { file: ShipmentDetail }) {
  return (
    <section aria-label="Approvals" className={cn(card, "[animation-delay:0.24s]")}>
      <div className="flex items-baseline justify-between px-[18px] pb-1.5 pt-3.5">
        <h2 className="m-0 text-[15px] font-semibold">
          Waiting for you <span className="mono text-[13px] font-normal text-ink-4">{file.approvals.length}</span>
        </h2>
        <Link href="/approvals" className="text-[12.5px]">
          All approvals
        </Link>
      </div>
      {file.approvals.length === 0 ? (
        <p className="m-0 px-[18px] pb-3.5 text-[13px] text-ink-4">Nothing on this shipment needs your approval.</p>
      ) : (
        <ul className="m-0 list-none px-2 pb-2 pt-0">
          {file.approvals.map((a) => (
            <li key={a.id}>
              <Link href={`/approvals?id=${a.id}`} className="flex gap-2.5 rounded-control px-2.5 py-2 text-ink transition-colors hover:bg-subtle hover:text-ink">
                <AiMark size={14} className="mt-0.5" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-medium">{a.title}</span>
                  <span className="block text-[12.5px] text-ink-4">{a.summary}</span>
                </span>
                <span className="mono shrink-0 text-[12px] text-ink-4" suppressHydrationWarning>
                  {formatTime(a.created_at)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Row({ k, children, mono }: { k: string; children: ReactNode; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-[5px] text-[13px]">
      <dt className="shrink-0 text-ink-4">{k}</dt>
      <dd className={cn("m-0 min-w-0 text-right text-ink", mono && "mono")}>{children}</dd>
    </div>
  );
}

export function DetailsCard({ file }: { file: ShipmentDetail }) {
  const [tab, setTab] = useState<"cargo" | "booking" | "parties">("cargo");
  const c = file.cargo_details;
  const qty = (v: { value: string; unit: string }) => `${v.value} ${v.unit}`.trim();
  return (
    <section aria-label="Shipment details" className={cn(card, "[animation-delay:0.26s]")}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-[18px] pb-1 pt-3">
        <h2 className="m-0 text-[15px] font-semibold">Details</h2>
        <div role="tablist" aria-label="Details" className="flex gap-0.5 rounded-[7px] bg-canvas p-[3px] text-[12px]">
          {(["cargo", "booking", "parties"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn("rounded-[5px] px-[9px] py-[3px] capitalize max-md:py-2.5", tab === t ? "bg-white font-medium text-ink shadow-tab" : "text-ink-3 hover:text-ink")}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" aria-label={tab} className="px-[18px] pb-3">
        {tab === "cargo" && (
          <dl className="m-0">
            <Row k="Goods">{c.description}</Row>
            <Row k="HS code" mono>{c.hs_code}</Row>
            <Row k="Packages">{c.packages}</Row>
            <Row k="Net weight" mono>{qty(c.net_weight)}</Row>
            <Row k="Gross weight" mono>{qty(c.gross_weight)}</Row>
            <Row k="Invoice value" mono>{formatMoney(file.value)}</Row>
            <Row k="Incoterm">{file.incoterm}</Row>
            <Row k="Payment terms">{file.payment_terms}</Row>
          </dl>
        )}
        {tab === "booking" &&
          (file.booking ? (
            <dl className="m-0">
              <Row k="Booking no." mono>{file.booking.number}</Row>
              <Row k="Carrier">{file.booking.carrier}</Row>
              <Row k="Vessel · voyage">{file.booking.vessel}</Row>
              <Row k="Route" mono>{file.pol} → {file.pod}</Row>
              <Row k="ETD" mono>{formatDate(file.etd, { day: "2-digit", month: "short", year: "numeric" })}</Row>
              <Row k="ETA" mono>{formatDate(file.eta, { day: "2-digit", month: "short", year: "numeric" })}</Row>
              <Row k="Containers">{file.containers.length ? `${file.containers.length} × ${file.containers[0].type}` : "Not released"}</Row>
            </dl>
          ) : (
            <p className="m-0 py-2 text-[13px] text-ink-4">{file.carrier ? `Space requested with ${file.carrier}; no confirmation yet.` : "Not booked yet. Freight quotes appear here once requested."}</p>
          ))}
        {tab === "parties" && (
          <ul className="m-0 list-none p-0">
            {file.parties.map((p) => (
              <li key={p.role} className="flex items-baseline justify-between gap-3 border-t border-canvas py-[7px] text-[13px] first:border-t-0">
                <span className="w-[76px] shrink-0 text-ink-4">{p.role}</span>
                <span className="min-w-0 flex-1 text-right">
                  <Link href={`/parties?id=${p.id}`} className="font-medium text-ink hover:text-action">
                    {p.name}
                  </Link>
                  <span className="block text-[12px] text-ink-4">{p.contact}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

const ASKS = ["What could miss the vessel?", "Draft buyer update", "Compare BL with invoice"];

export function AskCard({ file }: { file: ShipmentDetail }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const go = (q: string) => router.push(`/purser?q=${encodeURIComponent(`${q} · ${file.ref}`)}`);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (text.trim()) go(text.trim());
  };
  return (
    <section aria-label="Ask Purser" className="flex animate-up flex-col gap-2.5 rounded-card border border-hairline bg-gradient-to-b from-[#fbfaff] to-white px-4 py-3.5 [animation-delay:0.28s]">
      <form onSubmit={submit} className="flex h-[42px] items-center gap-2.5 rounded-[10px] border border-control bg-white px-3 focus-within:border-action max-md:h-11">
        <AiMark size={16} />
        <input
          aria-label="Ask about this shipment"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Ask or instruct — “what's blocking LEO?”"
          className="min-w-0 flex-1 border-0 bg-transparent text-[13.5px] outline-none"
        />
        {text.trim() && (
          <button type="submit" className="text-[12.5px] font-medium text-action">
            Ask
          </button>
        )}
      </form>
      <div className="flex flex-wrap gap-1.5">
        {ASKS.map((a) => (
          <button key={a} type="button" onClick={() => go(a)} className="press h-7 rounded-[14px] border border-control bg-white px-2.5 text-[12.5px] text-ink-2 hover:border-ink-6 hover:bg-canvas max-md:h-11 max-md:rounded-full">
            {a}
          </button>
        ))}
      </div>
    </section>
  );
}
