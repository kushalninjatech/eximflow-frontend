"use client";

import Link from "next/link";
import { useId, type Ref } from "react";
import { autonomyEligibility, type Approval, type ApprovalEdits, type QuoteOption } from "@/lib/api/approvals/legacy";
import { demoUser } from "@/lib/auth/session";
import { cn } from "@/lib/cn";
import { formatDate, formatMoney, formatTime } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { AiMark, Pill } from "@/components/ui/primitives";
import { CHANNEL_LABEL, expiryClass, shortDuration } from "./format";

export type MessageEdits = { subject?: string; body?: string };

export function chosenOption(a: Approval, edits?: ApprovalEdits): number {
  if (a.payload.kind !== "quotes") return -1;
  if (edits && "option_index" in edits) return edits.option_index;
  return Math.max(0, a.payload.options.findIndex((o) => o.recommended));
}

/** The CTA follows an edited choice: "Book recommended" → "Book Line A". */
export function ctaLabel(a: Approval, edits?: ApprovalEdits): string {
  if (a.payload.kind !== "quotes") return a.cta;
  const o = a.payload.options[chosenOption(a, edits)];
  return o && !o.recommended ? `Book ${o.name.split(" · ")[0]}` : a.cta;
}

export function ApprovalDetail({
  approval: a,
  now,
  editing,
  onEditing,
  edits,
  onEdits,
  allow,
  onAllow,
  editorRef,
}: {
  approval: Approval;
  now: number;
  editing: boolean;
  onEditing: (on: boolean) => void;
  edits?: ApprovalEdits;
  onEdits: (e: ApprovalEdits | undefined) => void;
  allow: boolean;
  onAllow: (on: boolean) => void;
  editorRef?: Ref<HTMLTextAreaElement | HTMLInputElement>;
}) {
  const pct = Math.round(a.confidence * 100);
  const pending = a.status === "pending";
  const ms = Date.parse(a.expires_at) - now;
  const flow = [
    { k: "Trigger", v: a.reasoning.trigger },
    { k: "Reasoning", v: a.reasoning.reasoning },
    { k: "If approved", v: a.reasoning.if_approved },
  ];

  return (
    <>
      <div className="flex animate-up flex-wrap justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <AiMark size={36} className="rounded-[10px]" />
          <div className="min-w-0">
            <div className="text-[12.5px] text-ink-4">Suggested by AI · {a.automation}</div>
            <h2 className="m-0 mt-0.5 text-[21px] font-semibold tracking-[-0.02em]">{a.title}</h2>
            <div className="mt-1 text-[13px] text-ink-3">
              To <strong className="font-medium text-ink">{a.target.name}</strong> · {CHANNEL_LABEL[a.target.channel]} ·{" "}
              <Link href={`/shipments/${a.shipment_ref}`} className="mono">{a.shipment_ref}</Link>
              {a.document_id && (
                <>
                  {" "}· <Link href={`/documents/${a.document_id}`}>Open document review</Link>
                </>
              )}
            </div>
          </div>
        </div>
        <div className="text-[12.5px] text-ink-4 shell:text-right">
          <div>
            <span className="sr-only">Confidence: </span>
            <span className={cn("mono", pct < 90 ? "text-warn-ink" : "text-ink")}>{pct}% confident</span>
          </div>
          <div className="mt-1.5 h-1 w-[120px] overflow-hidden rounded bg-line-soft shell:ml-auto" aria-hidden="true">
            <div className={cn("h-1", pct < 90 ? "bg-warn" : "bg-ok")} style={{ width: `${pct}%` }} />
          </div>
          {pending ? (
            <div className="mt-1.5" suppressHydrationWarning>
              {ms > 0 ? "Expires in " : ""}
              <span className={cn("mono", expiryClass(a.tone))}>{shortDuration(ms)}</span>
              <span className="block text-[12px]">before {a.deadline_label}</span>
            </div>
          ) : null}
        </div>
      </div>

      {!pending && <ResolvedBanner approval={a} />}

      <div className="grid animate-up grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-2.5" style={{ animationDelay: "0.05s" }}>
        {flow.map((s) => (
          <div key={s.k} className="rounded-[10px] border border-hairline bg-sunken px-3.5 py-3">
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.02em] text-ink-4">{s.k}</div>
            <div className="mt-1.5 text-[13px] leading-normal text-ink-2">{s.v}</div>
          </div>
        ))}
      </div>

      {a.payload.kind === "message" ? (
        <MessagePreview
          approval={a}
          payload={a.payload}
          editing={editing && pending}
          onEditing={onEditing}
          edits={edits && !("option_index" in edits) ? edits : undefined}
          onEdits={onEdits}
          canEdit={pending}
          editorRef={editorRef}
        />
      ) : (
        <QuotesPreview options={a.payload.options} chosen={chosenOption(a, edits)} disabled={!pending} onChoose={(i) => onEdits(a.payload.kind === "quotes" && a.payload.options[i]?.recommended ? undefined : { option_index: i })} />
      )}

      {pending && <AllowSimilar approval={a} on={allow} onChange={onAllow} />}
    </>
  );
}

function ResolvedBanner({ approval: a }: { approval: Approval }) {
  const when = a.resolved_at ? `${formatDate(a.resolved_at)} at ${formatTime(a.resolved_at)}` : "";
  return (
    <div role="status" className={cn("rounded-card border px-4 py-3 text-[13px]", a.status === "approved" ? "border-ok-line bg-ok-tint text-ok-ink" : "border-block-line bg-block-tint text-block-ink")}>
      {a.status === "approved" ? `Approved · sent ${when}` : `Rejected ${when}${a.reject_reason ? ` · “${a.reject_reason}”` : ""}`}
    </div>
  );
}

function MessagePreview({
  approval: a,
  payload,
  editing,
  onEditing,
  edits,
  onEdits,
  canEdit,
  editorRef,
}: {
  approval: Approval;
  payload: { subject?: string; body: string };
  editing: boolean;
  onEditing: (on: boolean) => void;
  edits?: MessageEdits;
  onEdits: (e: ApprovalEdits | undefined) => void;
  canEdit: boolean;
  editorRef?: Ref<HTMLTextAreaElement | HTMLInputElement>;
}) {
  const ids = useId();
  const wa = a.target.channel === "whatsapp";
  const subject = edits?.subject ?? payload.subject;
  const body = edits?.body ?? payload.body;
  const edited = !!edits && (edits.subject !== undefined || edits.body !== undefined);

  const update = (patch: MessageEdits) => {
    const next = { ...edits, ...patch };
    if (next.subject === payload.subject) delete next.subject;
    if (next.body === payload.body) delete next.body;
    onEdits(next.subject === undefined && next.body === undefined ? undefined : next);
  };

  return (
    <div className="animate-up overflow-hidden rounded-card border border-hairline" style={{ animationDelay: "0.1s" }}>
      <div className="flex items-center justify-between gap-3 border-b border-line-soft bg-subtle px-3.5 py-2.5 text-[12.5px] text-ink-3">
        <span className="min-w-0 truncate">
          {CHANNEL_LABEL[a.target.channel]} draft{subject && !editing ? ` · ${subject}` : ""}
          {edited && !editing && <Pill tone="info" className="ml-2">Edited</Pill>}
        </span>
        {canEdit && (
          <span className="flex shrink-0 gap-1.5">
            {editing && edited && (
              <Button size="sm" variant="ghost" className="h-[26px]" onClick={() => { onEdits(undefined); onEditing(false); }}>
                Discard edits
              </Button>
            )}
            <Button size="sm" className="h-[26px] max-shell:h-11" aria-pressed={editing} onClick={() => onEditing(!editing)}>
              {editing ? "Done editing" : "Edit"}
            </Button>
          </span>
        )}
      </div>
      <div className={cn("p-4", wa ? "bg-[#efeae2]" : "bg-white")}>
        {editing ? (
          <div className="flex flex-col gap-2.5">
            {payload.subject !== undefined && (
              <div className="flex flex-col gap-1">
                <label htmlFor={`${ids}-s`} className="text-[12px] text-ink-4">Subject</label>
                <input
                  id={`${ids}-s`}
                  value={subject ?? ""}
                  onChange={(e) => update({ subject: e.target.value })}
                  className="h-9 rounded-control border border-control px-2.5 text-[13.5px] outline-none focus:border-action"
                />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label htmlFor={`${ids}-b`} className={cn("text-[12px]", wa ? "text-ink-3" : "text-ink-4")}>Message</label>
              <textarea
                id={`${ids}-b`}
                ref={editorRef as Ref<HTMLTextAreaElement>}
                value={body}
                onChange={(e) => update({ body: e.target.value })}
                rows={Math.min(16, body.split("\n").length + 2)}
                className="w-full resize-y rounded-control border border-control bg-white px-3 py-2.5 text-[13.5px] leading-[1.6] text-ink-2 outline-none focus:border-action"
              />
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "whitespace-pre-line text-[13.5px] leading-[1.6] text-ink-2",
              wa && "ml-auto max-w-[480px] rounded-[10px_10px_2px_10px] bg-[#d9fdd3] px-3.5 py-3 shadow-[0_1px_1px_rgb(0_0_0/0.08)]",
            )}
          >
            {body}
          </div>
        )}
      </div>
    </div>
  );
}

function QuotesPreview({ options, chosen, disabled, onChoose }: { options: QuoteOption[]; chosen: number; disabled: boolean; onChoose: (i: number) => void }) {
  const name = useId();
  return (
    <fieldset className="m-0 animate-up overflow-hidden rounded-card border border-hairline p-0" style={{ animationDelay: "0.1s" }}>
      <legend className="sr-only">Choose a freight quote</legend>
      {options.map((q, i) => {
        const on = i === chosen;
        return (
          <label
            key={q.name}
            className={cn(
              "grid cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 border-t border-canvas px-4 py-3 first:border-t-0 shell:grid-cols-[auto_1.4fr_1fr_1fr_1fr_auto] shell:gap-3",
              on ? "bg-action-tint/60" : "bg-white hover:bg-subtle",
              disabled && "cursor-default",
            )}
          >
            <input type="radio" name={name} checked={on} disabled={disabled} onChange={() => onChoose(i)} className="size-4 accent-action" />
            <span className="font-medium">{q.name}</span>
            <span className="text-right text-[11.5px] font-semibold text-action shell:order-last">{q.recommended ? "Recommended" : ""}</span>
            <span className="mono col-start-2 text-[13px] shell:col-start-auto">{formatMoney(q.price, { decimals: 0 })} / {q.per}</span>
            <span className="col-start-2 text-[13px] text-ink-3 shell:col-start-auto">{q.transit_days} days</span>
            <span className="col-start-2 text-[13px] text-ink-3 shell:col-start-auto">{q.free_days} free days</span>
          </label>
        );
      })}
    </fieldset>
  );
}

function AllowSimilar({ approval: a, on, onChange }: { approval: Approval; on: boolean; onChange: (on: boolean) => void }) {
  const ok = autonomyEligibility(a, demoUser.role);
  if (!ok.allowed) {
    return (
      <p className="m-0 flex items-start gap-2.5 text-[13px] text-ink-4">
        <IconLock />
        <span>
          <span className="text-ink-2">Always asks you.</span> {ok.reason}
        </span>
      </p>
    );
  }
  return (
    <label className="flex cursor-pointer items-center gap-3 text-[13px] text-ink-2">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label="Allow this from now on"
        onClick={() => onChange(!on)}
        className={cn("flex h-5 w-9 shrink-0 rounded-[10px] p-0.5 transition-colors max-shell:my-3", on ? "bg-action" : "bg-ink-6")}
      >
        <span className={cn("size-4 rounded-full bg-white shadow-[0_1px_2px_rgb(0_0_0/0.2)] transition-transform duration-200 ease-out-expo", on && "translate-x-4")} />
      </button>
      <span>
        Send messages like this to {a.target.short_name} without asking <span className="text-ink-4">· you can undo for 30 s</span>
      </span>
    </label>
  );
}

function IconLock() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 shrink-0">
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
