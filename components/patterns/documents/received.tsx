"use client";

// §5.7 Received documents — the PDF with evidence boxes on the left, fields on the right with their source
// (read by AI with confidence and an evidence box, or typed by a person); confirm or correct each field. DOC-05.
import { useMemo, useState, type KeyboardEvent } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { cn } from "@/lib/cn";
import { useToast } from "@/components/ui/toast";
import { AiMark } from "@/components/ui/primitives";
import { IconCheck, IconEdit } from "@/components/ui/icons";
import { PdfViewer, type EvidenceBox } from "@/components/ui/documents";
import { useMembers, memberName } from "@/lib/api/comments";
import { usePhone } from "../hooks";
import { usePatternsT } from "../i18n";
import { ErrorPanel, RecordPageSkeleton } from "../states/states";
import { DateText } from "../table/cells";
import { useConfirmField, useCorrectField, useDocumentFields, useDocumentFileUrl, type DocField } from "./data";

export interface ReceivedDocumentReviewProps {
  screen?: string;
  documentId: string;
  title: string;
  /** Read-only (role can't review, or the document is final). */
  readOnly?: boolean;
  /** Called when nothing is left to review. */
  onAllReviewed?: () => void;
  /** PDF source in mock mode. */
  mockSrc?: string;
  className?: string;
}

function tone(f: DocField): EvidenceBox["tone"] {
  if (f.status === "needs_review") return (f.confidence ?? 1) < 0.8 ? "block" : "warn";
  if (f.status === "corrected" || f.status === "confirmed") return "ok";
  return "ai";
}

export function ReceivedDocumentReview({ screen = "DOC-05", documentId, title, readOnly, onAllReviewed, mockSrc, className }: ReceivedDocumentReviewProps) {
  const t = usePatternsT();
  const toast = useToast();
  const phone = usePhone();
  const fields = useDocumentFields(documentId);
  const file = useDocumentFileUrl(documentId, mockSrc);
  const members = useMembers();
  const confirm = useConfirmField();
  const correct = useCorrectField();
  const [active, setActive] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [reason, setReason] = useState("");
  const [pane, setPane] = useState<"fields" | "page">("fields");

  const all = useMemo(() => fields.data?.groups.flatMap((g) => g.fields) ?? [], [fields.data]);
  // Review starts with what needs a person, lowest confidence first.
  const ordered = useMemo(() => [...all].sort((a, b) => Number(b.status === "needs_review") - Number(a.status === "needs_review") || (a.confidence ?? 1) - (b.confidence ?? 1)), [all]);
  const boxes: EvidenceBox[] = useMemo(
    () => all.flatMap((f) => f.evidence.slice(0, 1).map((ev) => ({ id: f.key, page: ev.page_number, bbox: [ev.bbox?.x0 ?? 0, ev.bbox?.y0 ?? 0, ev.bbox?.x1 ?? 0, ev.bbox?.y1 ?? 0] as [number, number, number, number], label: f.label, tone: tone(f) }))),
    [all],
  );
  const s = fields.data?.summary;
  const left = all.filter((f) => f.status === "needs_review").length;

  const doConfirm = (f: DocField) =>
    confirm.mutate(
      { path: { document_id: documentId, field_key: f.key }, ifMatch: `W/"${f.version}"` },
      {
        onSuccess: () => {
          toast(t("review.confirmed", { field: f.label }));
          if (left === 1) onAllReviewed?.();
          const next = ordered.find((x) => x.key !== f.key && x.status === "needs_review");
          if (next) setActive(next.key);
        },
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  const doCorrect = (f: DocField) =>
    correct.mutate(
      { path: { document_id: documentId, field_key: f.key }, body: { value: draft.trim() || null, reason: reason.trim() || null }, ifMatch: `W/"${f.version}"` },
      {
        onSuccess: () => {
          setEditing(null);
          toast(t("review.corrected", { field: f.label }));
        },
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  const onKey = (e: KeyboardEvent<HTMLLIElement>, f: DocField, i: number) => {
    if (editing || e.target !== e.currentTarget) return;
    const go = (j: number) => {
      const el = document.querySelectorAll<HTMLElement>("[data-review-field]")[j];
      el?.focus();
      if (ordered[j]) setActive(ordered[j].key);
    };
    if (e.key === "ArrowDown" || e.key === "j") {
      e.preventDefault();
      go(Math.min(ordered.length - 1, i + 1));
    } else if (e.key === "ArrowUp" || e.key === "k") {
      e.preventDefault();
      go(Math.max(0, i - 1));
    } else if (e.key === "Enter" && !readOnly && f.status === "needs_review") {
      e.preventDefault();
      doConfirm(f);
    } else if (e.key.toLowerCase() === "e" && !readOnly) {
      e.preventDefault();
      setDraft(f.value ?? "");
      setReason("");
      setEditing(f.key);
    }
  };

  if (fields.isLoading) return <RecordPageSkeleton />;
  if (fields.error) return <ErrorPanel error={fields.error} onRetry={() => fields.refetch()} />;

  const viewer = (
    // One fixed height for the placeholder, the lazy viewer's skeleton and the viewer, so the fields below it (stacked
    // layout under xl) don't shift while pdf.js loads.
    <section aria-label={t("review.page")} className="min-w-0 overflow-hidden rounded-card border border-hairline bg-sunken" style={{ height: "max(560px, min(78vh, 900px))" }}>
      {file.data ? <PdfViewer src={file.data} title={title} boxes={boxes} activeBox={active} onBoxClick={(id) => setActive(id)} height="100%" /> : file.error ? <ErrorPanel error={file.error} compact /> : <span className="block h-full animate-pulse bg-canvas" />}
    </section>
  );

  return (
    <div data-screen={screen} className={cn("flex min-w-0 flex-col gap-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 text-[18px] font-semibold">{title}</h2>
        {s && (
          <span className="flex flex-wrap items-center gap-3 text-[12.5px]">
            <span className={left ? "font-medium text-warn-ink" : "text-ok-ink"}>{left ? t("review.left", { count: left }) : t("review.allDone")}</span>
            {s.lowest_confidence !== null && s.lowest_confidence_field && <span className="text-ink-4">{t("review.lowest", { pct: Math.round(s.lowest_confidence * 100), field: s.lowest_confidence_field })}</span>}
          </span>
        )}
      </div>
      {phone && (
        <div role="radiogroup" aria-label={t("review.view")} className="flex rounded-control bg-canvas p-[3px]">
          {(["fields", "page"] as const).map((p) => (
            <button key={p} type="button" role="radio" aria-checked={pane === p} onClick={() => setPane(p)} className={cn("h-10 flex-1 rounded-md text-[13px]", pane === p ? "bg-panel font-medium shadow-tab" : "text-ink-3")}>
              {p === "fields" ? t("review.fields") : t("review.page")}
            </button>
          ))}
        </div>
      )}
      <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(360px,0.8fr)]">
        {(!phone || pane === "page") && viewer}
        {(!phone || pane === "fields") && (
          <section aria-label={t("review.fields")} className="flex min-w-0 flex-col rounded-card border border-hairline bg-panel">
            <ul className="m-0 list-none divide-y divide-line-soft p-0">
              {ordered.map((f, i) => {
                const ai = !f.reviewed_by && f.confidence !== null;
                const who = memberName(members.data, f.reviewed_by);
                const isActive = active === f.key;
                return (
                  <li
                    key={f.key}
                    data-review-field
                    tabIndex={0}
                    aria-current={isActive || undefined}
                    onFocus={() => setActive(f.key)}
                    onClick={() => setActive(f.key)}
                    onKeyDown={(e) => onKey(e, f, i)}
                    className={cn("flex flex-col gap-1.5 px-4 py-3 outline-none transition-colors focus-visible:shadow-[inset_2px_0_0_var(--color-action)]", isActive ? "bg-action-tint/60" : "hover:bg-subtle")}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] text-ink-4">
                        {f.label}
                        {f.is_high_stakes && <span className="ml-1.5 rounded-[4px] bg-canvas px-1 text-[10.5px] text-ink-3">{t("review.highStakes")}</span>}
                      </span>
                      <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-medium", f.status === "needs_review" ? ((f.confidence ?? 1) < 0.8 ? "bg-block-tint text-block-ink" : "bg-warn-tint text-warn-ink") : f.status === "auto_accepted" ? "bg-canvas text-ink-4" : "bg-ok-tint text-ok-ink")}>
                        {t(`review.status.${f.status}`)}
                      </span>
                    </div>
                    {editing === f.key ? (
                      <form noValidate
                        className="flex flex-col gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          doCorrect(f);
                        }}
                      >
                        <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setEditing(null))} aria-label={f.label} className="h-9 rounded-control border border-action bg-panel px-2.5 text-[14px] outline-none max-md:h-11 pointer-coarse:h-11" />
                        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("review.reasonPlaceholder")} aria-label={t("review.reason")} className="h-8 rounded-control border border-control bg-panel px-2.5 text-[12.5px] outline-none focus:border-action max-md:h-11 pointer-coarse:h-11" />
                        <span className="flex gap-1.5">
                          <button type="submit" disabled={correct.isPending} className="h-8 rounded-control bg-ink px-3 text-[12.5px] font-medium text-on-ink disabled:opacity-50 max-md:h-11 pointer-coarse:h-11">
                            {t("review.saveCorrection")}
                          </button>
                          <button type="button" onClick={() => setEditing(null)} className="h-8 rounded-control px-2.5 text-[12.5px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
                            {t("common.cancel")}
                          </button>
                        </span>
                      </form>
                    ) : (
                      <span className={cn("break-words text-[14px] text-ink", (f.data_type === "code" || f.data_type === "money") && "mono")}>{f.value ?? <span className="text-ink-4">{t("common.notStated")}</span>}</span>
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
                      {ai ? (
                        <span className="inline-flex items-center gap-1.5 text-ink-3">
                          <AiMark size={11} />
                          {t("review.readByAi", { pct: Math.round((f.confidence ?? 0) * 100) })}
                          {f.evidence[0] && <span className="truncate text-ink-4">· “{f.evidence[0].quote}”</span>}
                        </span>
                      ) : (
                        <span className="text-ink-3">
                          {f.status === "corrected" ? t("review.typedBy", { who: who ?? t("history.someone") }) : t("review.confirmedBy", { who: who ?? t("history.someone") })} {f.reviewed_at && <DateText value={f.reviewed_at} mode="relative" className="text-ink-4" />}
                        </span>
                      )}
                      {!readOnly && editing !== f.key && (
                        <span className="flex gap-1">
                          {f.status === "needs_review" && (
                            <button type="button" onClick={(e) => (e.stopPropagation(), doConfirm(f))} className="inline-flex h-7 items-center gap-1 rounded-control px-2 text-[12px] font-medium text-ok-ink hover:bg-ok-tint max-md:h-11 pointer-coarse:h-11">
                              <IconCheck size={12} />
                              {t("review.confirm")}
                            </button>
                          )}
                          <button type="button" onClick={(e) => (e.stopPropagation(), setDraft(f.value ?? ""), setReason(""), setEditing(f.key))} className="inline-flex h-7 items-center gap-1 rounded-control px-2 text-[12px] text-ink-3 hover:bg-hover max-md:h-11 pointer-coarse:h-11">
                            <IconEdit size={12} />
                            {t("review.correct")}
                          </button>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
            {fields.data && fields.data.missing.length > 0 && (
              <div className="border-t border-line-soft px-4 py-3 text-[12.5px] text-ink-3">
                {t("review.missing", { fields: fields.data.missing.map((m) => m.label).join(", ") })}
              </div>
            )}
            <p className="m-0 border-t border-line-soft px-4 py-2.5 text-[11.5px] text-ink-4 max-md:hidden">{t("review.keys")}</p>
          </section>
        )}
      </div>
    </div>
  );
}
