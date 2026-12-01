"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ApiError, errorMessage } from "@/lib/api/core";
import { useDecideFinding, useDocument, useSendCorrection, type DocumentDetail, type FindingDecision } from "@/lib/api/documents/legacy";
import { cn } from "@/lib/cn";
import { formatTime } from "@/lib/format";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { IconClose } from "@/components/ui/icons";
import { Kbd, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useHotkeys } from "@/components/approvals/use-hotkeys";
import { DocumentPaper } from "./document-paper";
import { FindingCard } from "./finding-card";
import styles from "./review.module.css";
import { sourceLine } from "./status";

const ZOOMS = [0.75, 1, 1.25, 1.5, 1.75, 2];

const dark = {
  border: "border-[#2c3748]",
  ghost: "press flex items-center justify-center rounded-[7px] border border-[#2c3748] bg-transparent text-[#d4d4d8] hover:bg-[#26313f] disabled:opacity-40",
};

export function DocumentReviewScreen({ id }: { id: string }) {
  const q = useDocument(id);

  if (q.isError) {
    const missing = q.error instanceof ApiError && q.error.status === 404;
    return (
      <Shell>
        <div role="alert" className="m-auto flex max-w-md flex-col items-center gap-3 px-6 py-24 text-center text-[#e4e4e7]">
          <h1 className="m-0 text-[17px] font-semibold">{missing ? "Document not found" : "Couldn’t load this document"}</h1>
          <p className="m-0 text-[13.5px] text-[#a1a1aa]">{missing ? `There is no document with the id “${id}”. It may have been removed.` : errorMessage(q.error)}</p>
          <div className="flex gap-2">
            {!missing && <button type="button" onClick={() => q.refetch()} className={buttonClass("secondary")}>Try again</button>}
            <ButtonLink href="/documents" variant="secondary">See all documents</ButtonLink>
          </div>
        </div>
      </Shell>
    );
  }
  if (!q.data) return <ReviewSkeleton />;
  return <Review doc={q.data} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col bg-[#111113] text-ink min-[1100px]:h-screen">{children}</div>;
}

function Review({ doc }: { doc: DocumentDetail }) {
  const router = useRouter();
  const toast = useToast();
  const decide = useDecideFinding(doc.id);
  const send = useSendCorrection(doc.id);
  const [zoomIdx, setZoomIdx] = useState(1);
  const firstOpen = Math.max(0, doc.findings.findIndex((f) => f.decision === null));
  const [active, setActive] = useState(firstOpen);
  const [flash, setFlash] = useState<string | null>(null);
  const cardRefs = useRef<(HTMLElement | null)[]>([]);
  const paperRef = useRef<HTMLDivElement>(null);

  const findings = doc.findings;
  const total = findings.length;
  const resolved = findings.filter((f) => f.decision !== null).length;
  const open = total - resolved;
  const corrections = findings.filter((f) => f.decision === "correct").length;
  const reviewing = doc.review === "needs_review";
  const canSend = reviewing && total > 0 && open === 0 && !send.isPending;
  const matched = doc.fields.filter((f) => f.status === "match");
  const lowest = doc.lowest_confidence;
  const activeFinding = findings[active];

  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), 1800);
    return () => clearTimeout(t);
  }, [flash]);

  const focusCard = (i: number) => {
    setActive(i);
    const el = cardRefs.current[i];
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };

  const showOnPage = (field: string) => {
    const el = paperRef.current?.querySelector<HTMLElement>(`[data-field="${field}"]`);
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
    setFlash(field);
  };

  const onDecide = (i: number, d: FindingDecision | null, advance = false) => {
    const f = findings[i];
    if (!f || !reviewing) return;
    decide.mutate({ findingId: f.id, decision: d }, { onError: (e) => toast(errorMessage(e), { tone: "block" }) });
    if (advance && d) {
      const next = findings.findIndex((x, j) => j > i && x.decision === null);
      if (next >= 0) focusCard(next);
    }
  };

  const doSend = () => {
    if (!canSend) return;
    send.mutate(undefined, {
      onSuccess: (res) => {
        if (res.approval_id) {
          toast("Correction request ready for your approval");
          router.push(`/approvals?id=${encodeURIComponent(res.approval_id)}`);
        } else {
          toast(`${doc.title} marked as checked`);
        }
      },
      onError: (e) => toast(errorMessage(e), { tone: "block" }),
    });
  };

  useHotkeys(
    {
      j: () => total && focusCard(Math.min(total - 1, active + 1)),
      k: () => total && focusCard(Math.max(0, active - 1)),
      a: () => activeFinding?.decision === null && onDecide(active, "accept", true),
      "mod+enter": doSend,
    },
    doc.extraction === "extracted",
  );

  const sendLabel = corrections > 0 || open > 0 ? `Send correction request to ${doc.correction_recipient.role}` : `Mark ${doc.kind_label.toLowerCase()} as checked`;
  const hint = open > 0 ? `Decide on ${open} more finding${open === 1 ? "" : "s"} to send` : null;

  return (
    <Shell>
      <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[#e4e4e7]">
        <div className="flex min-w-0 items-center gap-3">
          <Link href={`/shipments/${doc.shipment_ref}`} aria-label="Close review" className={cn(dark.ghost, "size-8 shrink-0 rounded-control text-[#a1a1aa] hover:text-white max-shell:size-11")}>
            <IconClose size={14} />
          </Link>
          <div className="min-w-0">
            <div className="text-[14px] font-medium">
              {doc.title}{" "}
              <span className="font-normal text-[#8e8e96]" suppressHydrationWarning>
                · from {sourceLine(doc)} · {formatTime(doc.received_at)}
              </span>
            </div>
            <div className="text-[12.5px] text-[#8e8e96]">
              <span className="mono">{doc.shipment_ref}</span> · {doc.customer} · {doc.cargo}
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-[#a1a1aa] max-sm:hidden">
          Compared with
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {doc.compared_with.map((s) => (
              <li key={s.label} className="inline-flex h-[26px] items-center gap-1.5 rounded-[13px] border border-[#2c3748] px-2.5 text-[#d4d4d8]">
                <span aria-hidden="true" className={cn("size-1.5 rounded-full", s.ok ? "bg-[#22c55e]" : "bg-warn")} />
                {s.label}
              </li>
            ))}
          </ul>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-wrap gap-2 px-2 pb-2 min-[1100px]:flex-nowrap">
        <section aria-label="Document" className="flex min-h-0 min-w-0 flex-[1_1_560px] flex-col overflow-hidden rounded-panel border border-[#26313f] bg-[#1a1a1d]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#26313f] px-3.5 py-2.5 text-[12.5px] text-[#a1a1aa]">
            <div className="flex gap-1">
              <span className={cn(dark.ghost, "h-7 px-2.5")}>Page 1 / {doc.page_count}</span>
              <button type="button" aria-label="Zoom out" disabled={zoomIdx === 0} onClick={() => setZoomIdx((z) => Math.max(0, z - 1))} className={cn(dark.ghost, "size-7 max-shell:size-11")}>−</button>
              <button type="button" aria-label="Zoom in" disabled={zoomIdx === ZOOMS.length - 1} onClick={() => setZoomIdx((z) => Math.min(ZOOMS.length - 1, z + 1))} className={cn(dark.ghost, "size-7 max-shell:size-11")}>+</button>
              <span className="mono self-center pl-1.5 text-[11.5px]" aria-live="polite">{Math.round(ZOOMS[zoomIdx] * 100)}%</span>
            </div>
            {doc.extraction === "extracted" ? (
              <span>
                {doc.fields_count} fields extracted · lowest <span className="mono text-[#e4e4e7]">{lowest === null ? "Not stated" : `${Math.round(lowest * 100)}% confident`}</span>
              </span>
            ) : (
              <span className="ai-shimmer">Reading {doc.page_count} pages…</span>
            )}
          </div>
          <div ref={paperRef} className="flex min-h-0 flex-1 items-start justify-center overflow-auto bg-[radial-gradient(ellipse_at_50%_0%,#26313f,#1a1a1d_70%)] p-7 max-sm:p-3">
            {doc.extraction === "extracted" ? (
              <DocumentPaper
                doc={doc}
                zoom={ZOOMS[zoomIdx]}
                activeField={activeFinding?.field ?? null}
                flashField={flash}
                onPick={(field) => {
                  const i = findings.findIndex((f) => f.field === field);
                  if (i >= 0) focusCard(i);
                }}
              />
            ) : (
              <ReadingPaper />
            )}
          </div>
        </section>

        <section aria-label="Findings" className="flex min-h-0 min-w-0 flex-[1_1_480px] flex-col overflow-hidden rounded-panel bg-white min-[1100px]:max-w-[620px]">
          <div className="flex flex-col gap-3 border-b border-line-soft px-5 pb-3 pt-4">
            <div className="flex items-center justify-between gap-3">
              <h1 className="m-0 text-[17px] font-semibold tracking-[-0.015em]">{heading(doc, open)}</h1>
              {total > 0 && <span className="mono shrink-0 text-[12.5px] text-ink-4">{resolved} of {total} resolved</span>}
            </div>
            {total > 0 && (
              <div className="h-1 overflow-hidden rounded bg-line-soft" role="progressbar" aria-label="Findings resolved" aria-valuemin={0} aria-valuemax={total} aria-valuenow={resolved}>
                <div className="h-1 rounded bg-ai transition-[width] duration-300 ease-out-expo" style={{ width: `${Math.round((resolved / total) * 100)}%` }} />
              </div>
            )}
          </div>

          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto bg-subtle px-4 py-3.5 *:shrink-0">
            {doc.review === "correction_requested" && doc.correction_approval_id && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-action-tint bg-action-tint px-3.5 py-2.5 text-[13px] text-ink-2">
                Correction request is waiting for approval.
                <Link href={`/approvals?id=${encodeURIComponent(doc.correction_approval_id)}`} className="font-medium">Open in Approvals</Link>
              </div>
            )}
            {doc.extraction !== "extracted" ? (
              <div className="rounded-card border border-hairline bg-white px-4 py-5 text-[13px] text-ink-3">
                <div className="ai-shimmer font-medium">Reading page 1 of {doc.page_count}…</div>
                <p className="mb-0 mt-1.5">Findings show up here once Document check compares it with {doc.compared_with.map((c) => c.label.toLowerCase()).join(" and ")}.</p>
              </div>
            ) : (
              <>
                {total === 0 && (
                  <div className="rounded-card border border-ok-line bg-ok-tint px-4 py-3.5 text-[13px] text-ok-ink">
                    Every field matches {doc.compared_with.map((c) => c.label.toLowerCase()).join(", ")}. Nothing to correct.
                  </div>
                )}
                {findings.map((f, i) => (
                  <FindingCard
                    key={f.id}
                    ref={(el) => {
                      cardRefs.current[i] = el;
                    }}
                    finding={f}
                    field={doc.fields.find((x) => x.key === f.field)}
                    docLabel={doc.kind_label}
                    index={i}
                    active={i === active}
                    locked={!reviewing}
                    onDecide={(d) => onDecide(i, d)}
                    onFocusCard={() => setActive(i)}
                    onShowOnPage={() => showOnPage(f.field)}
                  />
                ))}
                {matched.length > 0 && (
                  <details className="rounded-card border border-hairline bg-white px-3.5 py-3 text-[13px]">
                    <summary className="cursor-pointer font-medium">
                      {matched.length} fields match <span className="font-normal text-ink-4">· {doc.matched_summary}</span>
                    </summary>
                    <dl className="m-0 mt-2.5 grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] gap-x-3 gap-y-1.5 text-[12.5px]">
                      {matched.map((m) => (
                        <div key={m.key} className="contents">
                          <dt className="text-ink-4">{m.label}</dt>
                          <dd className="mono m-0 min-w-0 text-ink-2 [overflow-wrap:anywhere]">{m.value}</dd>
                          <dd className="m-0 text-right text-ok-ink" title={`Matches ${m.compared_with.join(", ")} · ${Math.round(m.confidence * 100)}% confident`}>
                            <span aria-hidden="true">✓</span>
                            <span className="sr-only">Matches {m.compared_with.join(", ")}</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </details>
                )}
              </>
            )}
          </div>

          <div className="sticky bottom-0 flex flex-wrap items-center gap-2 border-t border-line-soft bg-white px-4 py-3">
            {total > 0 && (
              <span className="flex gap-2.5 text-[12px] text-ink-4 max-md:hidden">
                <span><Kbd>J</Kbd>/<Kbd>K</Kbd> move</span>
                <span><Kbd>A</Kbd> accept</span>
              </span>
            )}
            {doc.review === "correction_requested" && doc.correction_approval_id ? (
              <ButtonLink href={`/approvals?id=${encodeURIComponent(doc.correction_approval_id)}`} variant="action" size="lg" className="ml-auto max-shell:h-11">
                Open correction request
              </ButtonLink>
            ) : doc.review === "checked" || doc.extraction !== "extracted" ? (
              <ButtonLink href={`/shipments/${doc.shipment_ref}`} variant="secondary" size="lg" className="ml-auto max-shell:h-11">
                Back to {doc.shipment_ref}
              </ButtonLink>
            ) : (
              <>
                {hint && <span id="send-hint" className="text-[12.5px] text-warn-ink max-md:w-full md:ml-auto">{hint}</span>}
                <button
                  type="button"
                  onClick={doSend}
                  disabled={!canSend}
                  aria-describedby={hint ? "send-hint" : undefined}
                  aria-keyshortcuts="Meta+Enter Control+Enter"
                  className={cn(buttonClass("action", "lg"), "max-shell:h-11 max-md:w-full", !hint && "ml-auto", "whitespace-normal")}
                >
                  {send.isPending ? "Sending…" : sendLabel}
                  <span className="mono text-[11px] opacity-80 max-md:hidden" aria-hidden="true">⌘↵</span>
                </button>
              </>
            )}
          </div>
        </section>
      </div>
    </Shell>
  );
}

function heading(doc: DocumentDetail, open: number): string {
  const total = doc.findings.length;
  if (doc.extraction !== "extracted") return "Reading this document";
  if (total === 0) return `No findings · all ${doc.fields_count} fields match`;
  if (doc.review === "correction_requested") return "Correction request sent for approval";
  if (doc.review === "checked") return `${total} finding${total === 1 ? "" : "s"} reviewed`;
  if (open === 0) return `All ${total} finding${total === 1 ? "" : "s"} decided`;
  return `${total} finding${total === 1 ? "" : "s"} need${total === 1 ? "s" : ""} a decision`;
}

function ReadingPaper() {
  return (
    <div className="relative flex w-full max-w-[700px] flex-col gap-3 overflow-hidden rounded bg-[#fdfdfb] p-[26px] shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)]" aria-label="Page is being read">
      <div className={styles.scan} aria-hidden="true" />
      {[60, 90, 75, 40, 85, 70, 55].map((w, i) => (
        <span key={i} className="block h-3 rounded bg-canvas" style={{ width: `${w}%` }} />
      ))}
    </div>
  );
}

function ReviewSkeleton() {
  return (
    <Shell>
      <div className="flex items-center gap-3 px-4 py-2.5">
        <Skeleton className="size-8 bg-[#26313f]" />
        <Skeleton className="h-9 w-72 bg-[#26313f]" />
      </div>
      <div className="flex flex-1 flex-wrap gap-2 px-2 pb-2" aria-busy="true" aria-label="Loading document">
        <div className="min-h-[420px] flex-[1_1_560px] rounded-panel bg-[#1a1a1d]" />
        <div className="flex min-h-[420px] flex-[1_1_480px] flex-col gap-3 rounded-panel bg-white p-5 min-[1100px]:max-w-[620px]">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-40" />
          <Skeleton className="h-40" />
        </div>
      </div>
    </Shell>
  );
}
