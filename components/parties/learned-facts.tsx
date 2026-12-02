"use client";

// PTY-12 Learned facts — "Learned from your history": what AI noticed about this party, waiting for a person to
// confirm or forget it. Only confirmed facts are used. Hidden when the memory feature is off (manual twin: notes
// and document rules).
import Link from "next/link";
import { useState } from "react";
import { AiLabel, AiMark, Confidence } from "@/components/ai";
import { Button, Textarea, useToast } from "@/components/ui";
import { DateText } from "@/components/patterns";
import { useErrorText } from "@/lib/i18n/errors";
import { useDecideFact, usePartyFacts, type LearnedFact } from "@/lib/api/parties";
import { pendingCount, sortFacts, toFactView, type FactEvidence } from "@/lib/api/parties/logic";
import { usePartiesT } from "./shared";

const SUBJECT_HREF: Record<string, (id: string | null, ref: string | null) => string | null> = {
  shipment: (_id, ref) => (ref ? `/shipments/${ref}` : null),
  message_thread: (id) => (id ? `/inbox?thread=${id}` : "/inbox"),
  document: (id) => (id ? `/documents/${id}` : null),
  sales_order: (id) => (id ? `/sales/orders/${id}` : null),
  invoice: (id) => (id ? `/payments/invoices/${id}` : null),
};

function EvidenceChip({ e }: { e: FactEvidence }) {
  const href = e.subjectType ? (SUBJECT_HREF[e.subjectType]?.(e.subjectId, e.ref) ?? null) : null;
  const text = e.ref ? `${e.label} · ${e.ref}` : e.label;
  const cls = "inline-flex max-w-full items-center truncate rounded-chip border border-hairline bg-panel px-1.5 py-0.5 text-[11.5px] text-ink-3";
  return href ? (
    <Link href={href} className={`${cls} hover:border-line hover:text-ink`}>
      {text}
    </Link>
  ) : (
    <span className={cls}>{text}</span>
  );
}

export function LearnedFacts({ partyId, canDecide }: { partyId: string; canDecide: boolean }) {
  const t = usePartiesT();
  const facts = usePartyFacts(partyId);
  const [showDecided, setShowDecided] = useState(false);
  const list = sortFacts(facts.data ?? []);
  const pending = list.filter((f) => f.status === "proposed");
  const done = list.filter((f) => f.status !== "proposed");
  return (
    <section aria-label={t("facts.title")} className="flex flex-col gap-3 border-b border-line-soft px-4 py-4">
      <h2 className="m-0 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-4">
        <AiMark size={12} />
        {t("facts.title")}
      </h2>
      <p className="m-0 text-[12.5px] text-ink-3">{pending.length ? t("facts.pendingNote", { count: pendingCount(list) }) : t("facts.allDecided")}</p>
      {facts.isLoading ? (
        <div className="h-20 animate-pulse rounded-card bg-line/60" />
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
          {pending.map((f) => (
            <FactItem key={f.id} fact={f} partyId={partyId} canDecide={canDecide} />
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <div className="flex flex-col gap-2">
          <button type="button" aria-expanded={showDecided} onClick={() => setShowDecided((v) => !v)} className="self-start text-[12.5px] font-medium text-ink-3 hover:text-ink max-md:min-h-11">
            {showDecided ? t("facts.hideDecided") : t("facts.showDecided", { count: done.length })}
          </button>
          {showDecided && (
            <ul className="m-0 flex list-none flex-col gap-1.5 p-0" aria-label={t("facts.decided")}>
              {done.map((f) => (
                <li key={f.id} className="flex flex-col gap-0.5 rounded-control bg-panel/60 px-2.5 py-2 text-[12.5px]">
                  <span className={f.status === "confirmed" ? "text-ink-2" : "text-ink-4 line-through decoration-ink-5"}>{f.text}</span>
                  <span className="text-[11.5px] text-ink-4">
                    {t(`facts.statuses.${f.status}`)}
                    {f.decided_at && (
                      <>
                        {" · "}
                        <DateText value={f.decided_at} />
                      </>
                    )}
                    {f.decision_note && ` · “${f.decision_note}”`}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

function FactItem({ fact, partyId, canDecide }: { fact: LearnedFact; partyId: string; canDecide: boolean }) {
  const t = usePartiesT();
  const toast = useToast();
  const errorText = useErrorText();
  const decide = useDecideFact(partyId);
  const [noting, setNoting] = useState<"confirm" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const v = toFactView(fact);
  const run = (decision: "confirm" | "reject", withNote?: string) =>
    decide.mutate(
      { factId: fact.id, decision, note: withNote?.trim() || null },
      {
        onSuccess: () => toast(decision === "confirm" ? t("facts.confirmed") : t("facts.forgotten"), { tone: "ok" }),
        onError: (e) => toast(errorText(e), { tone: "block" }),
      },
    );
  return (
    <li aria-label={v.text} className="flex flex-col gap-2 rounded-card border border-hairline bg-panel p-3 shadow-raise">
      <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        <AiLabel size="xs">{t("facts.suggested")}</AiLabel>
        <Confidence value={v.confidence / 100} />
      </span>
      <p className="m-0 text-[13px] font-medium leading-5 text-ink">{v.text}</p>
      {v.conflicts > 0 && <p className="m-0 text-[12px] font-medium text-warn-ink">{t("facts.conflict", { count: v.conflicts })}</p>}
      {v.evidence.length > 0 && (
        <span className="flex flex-wrap gap-1" aria-label={t("facts.evidence")}>
          {v.evidence.map((e, i) => (
            <EvidenceChip key={`${e.label}-${i}`} e={e} />
          ))}
        </span>
      )}
      {v.reviewBy && (
        <span className="text-[11.5px] text-ink-4">
          {t("facts.reviewBy")} <DateText value={v.reviewBy} />
        </span>
      )}
      {canDecide &&
        (noting ? (
          <div className="flex flex-col gap-2">
            <Textarea label={t("facts.note")} value={note} onChange={setNote} rows={2} maxLength={1000} />
            <span className="flex flex-wrap gap-1.5">
              <Button size="sm" variant={noting === "confirm" ? "primary" : "danger"} onClick={() => run(noting, note)} loading={decide.isPending}>
                {noting === "confirm" ? t("facts.confirm") : t("facts.reject")}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setNoting(null)}>
                {t("form.cancel")}
              </Button>
            </span>
          </div>
        ) : (
          <span className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="primary" onClick={() => run("confirm")} aria-label={t("facts.confirmLabel", { text: v.text })}>
              {t("facts.confirm")}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => run("reject")} aria-label={t("facts.rejectLabel", { text: v.text })}>
              {t("facts.reject")}
            </Button>
            <button type="button" onClick={() => setNoting("confirm")} className="ms-auto text-[12px] text-ink-4 hover:text-ink max-md:min-h-11">
              {t("facts.addNote")}
            </button>
          </span>
        ))}
    </li>
  );
}
