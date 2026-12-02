"use client";

// CUS-03 Review broker checklist: the broker's draft beside our invoice and packing data, field by field; approve
// it, or return it with corrections. With AI on the checklist column is read by AI with evidence ("Compared by
// AI"); with AI off the person types what the checklist says.
import { useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { useAiFeature } from "@/lib/api/me";
import { cn } from "@/lib/cn";
import { Button, Callout, Checkbox, Kbd, Textarea, useToast } from "@/components/ui";
import { PdfViewer } from "@/components/ui/documents";
import { AiLabel, Confidence } from "@/components/ai";
import { useDocumentFileUrl } from "@/components/patterns";
import { compareChecklist, correctionsFrom, decisionRefusal, useDecideCustomsChecklist, type Checklist, type CustomsJob } from "@/lib/api/customs";
import { expectedFromShipment, useChecklistReading } from "@/lib/api/customs/reading";
import type { ShipmentOption } from "@/lib/api/customs/lookup";
import { PaddedDialog, errorCode } from "./shared";

const MOCK_CHECKLISTS = new Set(["EXP-0412", "EXP-0418"]);

export function ChecklistReview({ open, onClose, checklist, job, shipment }: { open: boolean; onClose: () => void; checklist: Checklist; job: CustomsJob; shipment: ShipmentOption }) {
  const t = useT("customs");
  const errorText = useErrorText();
  const toast = useToast();
  const ai = useAiFeature("document_reading");
  const reading = useChecklistReading(checklist.document_id, shipment.id, ai.enabled);
  // Mock mode: the seeded checklists have synthetic broker PDFs; any other upload shows the generic sample.
  const file = useDocumentFileUrl(checklist.document_id, MOCK_CHECKLISTS.has(shipment.ref) ? `/customs/checklist-${shipment.ref}.pdf` : undefined);
  const decide = useDecideCustomsChecklist(shipment.id);
  const expected = useMemo(
    () => expectedFromShipment(shipment, { value: t("checklist.fields.value"), currency: t("checklist.fields.currency"), port: t("checklist.fields.port"), consignee: t("checklist.fields.consignee"), cargo: t("checklist.fields.cargo") }),
    [shipment, t],
  );
  // What the checklist says: AI's reading, or what the person typed (typed values win).
  const [typed, setTyped] = useState<Record<string, string>>({});
  const found = useMemo(() => {
    const out: Record<string, string | null> = {};
    for (const e of expected) out[e.field] = typed[e.field] ?? reading.data?.[e.field]?.value ?? null;
    return out;
  }, [expected, typed, reading.data]);
  const rows = compareChecklist(expected, found);
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const isTicked = (field: string, match: boolean) => ticked[field] ?? (!match && found[field] !== null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([]);
  const corrections = correctionsFrom(
    rows.filter((r) => isTicked(r.field, r.match)).map((r) => ({ ...r, match: false })),
    notes,
  );
  const refusal = decisionRefusal(job.checklists, checklist.version_no);
  const manual = !ai.enabled;

  const send = async (decision: "approve" | "return") => {
    setError(null);
    if (decision === "return" && corrections.length === 0) {
      setError(t("checklist.needCorrection"));
      return;
    }
    try {
      await decide.mutateAsync({ versionNo: checklist.version_no, body: { decision, corrections: decision === "return" ? corrections : [], note: note.trim() || null } });
      toast(decision === "approve" ? t("checklist.approved", { n: checklist.version_no }) : t("checklist.returned", { n: checklist.version_no, count: corrections.length }), { tone: "ok" });
      onClose();
    } catch (err) {
      const code = errorCode(err);
      setError(code === "checklist_not_latest" ? t("checklist.notLatest") : code === "checklist_decided" ? t("checklist.alreadyDecided") : errorText(err));
    }
  };

  const onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest("input[type=text],textarea")) {
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void send(corrections.length ? "return" : "approve");
      return;
    }
    const move = (to: number) => {
      const n = Math.max(0, Math.min(rows.length - 1, to));
      setActive(n);
      rowRefs.current[n]?.focus();
    };
    if (e.key === "j" || e.key === "ArrowDown") {
      e.preventDefault();
      move(active + 1);
    } else if (e.key === "k" || e.key === "ArrowUp") {
      e.preventDefault();
      move(active - 1);
    } else if (e.key === " " && (e.target as HTMLElement).tagName === "TR") {
      e.preventDefault();
      const r = rows[active];
      if (r) setTicked((x) => ({ ...x, [r.field]: !isTicked(r.field, r.match) }));
    } else if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void send("approve");
    }
  };

  return (
    <PaddedDialog
      open={open}
      onClose={onClose}
      size="xl"
      title={t("checklist.title")}
      description={`${shipment.ref} · ${t("checklist.version", { n: checklist.version_no })}${checklist.file_name ? ` · ${checklist.file_name}` : ""}`}
      dismissible={!decide.isPending}
      footer={
        refusal ? (
          <Button variant="secondary" onClick={onClose}>
            {t("form.close")}
          </Button>
        ) : (
          <>
            <Button variant="ghost" onClick={onClose} disabled={decide.isPending}>
              {t("form.cancel")}
            </Button>
            <Button variant="danger" onClick={() => void send("return")} disabled={decide.isPending || corrections.length === 0}>
              {t("checklist.return", { count: corrections.length })}
            </Button>
            <Button variant="primary" onClick={() => void send("approve")} loading={decide.isPending} title="⌘↵">
              {t("checklist.approve")}
            </Button>
          </>
        )
      }
    >
      <div className="grid min-h-0 gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]" onKeyDown={onKey}>
        <div className="h-[min(62vh,640px)] min-h-[320px] overflow-hidden rounded-card border border-hairline bg-sunken max-lg:h-[46vh]">
          {file.data ? <PdfViewer src={file.data} title={checklist.file_name ?? t("checklist.file")} /> : <div className="skeleton h-full w-full" />}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          {refusal && <Callout tone="warn">{refusal === "checklist_not_latest" ? t("checklist.notLatest") : t("checklist.alreadyDecided")}</Callout>}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {manual ? <p className="m-0 text-[12.5px] text-ink-4">{t("checklist.manualHint")}</p> : <AiLabel>{t("checklist.aiCompare")}</AiLabel>}
            <span aria-hidden="true" className="flex items-center gap-1.5 text-[12px] text-ink-4 max-md:hidden">
              <Kbd keys="j" /> <Kbd keys="k" /> {t("checklist.keysMove")} · <Kbd keys="space" /> {t("checklist.keysToggle")}
            </span>
          </div>
          <div className="rounded-card border border-hairline">
            <table className="w-full table-fixed border-collapse text-[13px]">
              <caption className="sr-only">{t("checklist.compare")}</caption>
              <thead>
                <tr className="bg-subtle text-[12px] text-ink-4">
                  <th scope="col" className="w-11 px-3 py-2 text-start font-medium">
                    <span className="sr-only">{t("checklist.correct")}</span>
                  </th>
                  <th scope="col" className="w-[26%] px-3 py-2 text-start font-medium">{t("checklist.field")}</th>
                  <th scope="col" className="px-3 py-2 text-start font-medium">{t("checklist.expected")}</th>
                  <th scope="col" className="px-3 py-2 text-start font-medium">{t("checklist.found")}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const read = reading.data?.[r.field];
                  const on = isTicked(r.field, r.match);
                  return (
                    <tr
                      key={r.field}
                      ref={(el) => {
                        rowRefs.current[i] = el;
                      }}
                      tabIndex={active === i ? 0 : -1}
                      onFocus={() => setActive(i)}
                      aria-selected={active === i}
                      className={cn("border-t border-hairline align-top outline-none focus-visible:bg-action-tint", !r.match && found[r.field] !== null && "bg-block-tint/40")}
                    >
                      <td className="px-3 py-2.5">
                        <Checkbox checked={on} onChange={(v) => setTicked((x) => ({ ...x, [r.field]: v }))} ariaLabel={t("checklist.correctField", { field: r.label })} disabled={!!refusal} />
                      </td>
                      <th scope="row" className="px-3 py-2.5 text-start font-medium text-ink-2">
                        {r.label}
                        <span className={cn("mt-0.5 block text-[11.5px] font-normal", r.match ? "text-ok-ink" : found[r.field] === null ? "text-ink-4" : "text-block-ink")}>
                          {found[r.field] === null ? t("checklist.notRead") : r.match ? t("checklist.match") : t("checklist.mismatch")}
                        </span>
                      </th>
                      <td className="mono break-words px-3 py-2.5 text-ink">{r.expected ?? "—"}</td>
                      <td className="min-w-0 break-words px-3 py-2.5">
                        {manual || typed[r.field] !== undefined ? (
                          <input
                            type="text"
                            aria-label={t("checklist.foundField", { field: r.label })}
                            value={typed[r.field] ?? read?.value ?? ""}
                            onChange={(e) => setTyped((x) => ({ ...x, [r.field]: e.target.value }))}
                            disabled={!!refusal}
                            className="mono h-8 w-full min-w-0 rounded-control border border-control bg-panel px-2 text-[13px] outline-none focus:border-action max-md:h-11"
                          />
                        ) : (
                          <span className="flex flex-col gap-1">
                            <span className="mono text-ink">{read?.value ?? "—"}</span>
                            {read?.confidence !== null && read?.confidence !== undefined && <Confidence value={read.confidence} />}
                            {read?.quote && <span className="text-[11.5px] italic text-ink-4">“{read.quote}”</span>}
                            {!refusal && (
                              <button type="button" className="self-start text-[12px] text-action hover:underline max-md:min-h-11" onClick={() => setTyped((x) => ({ ...x, [r.field]: read?.value ?? "" }))}>
                                {t("checklist.typeInstead")}
                              </button>
                            )}
                          </span>
                        )}
                        {on && (
                          <input
                            type="text"
                            aria-label={t("checklist.noteFor", { field: r.label })}
                            placeholder={t("checklist.notePlaceholder")}
                            value={notes[r.field] ?? ""}
                            onChange={(e) => setNotes((x) => ({ ...x, [r.field]: e.target.value }))}
                            className="mt-1.5 h-8 w-full min-w-0 rounded-control border border-control bg-panel px-2 text-[12.5px] outline-none focus:border-action max-md:h-11"
                          />
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {reading.isLoading && ai.enabled && <p className="m-0 text-[12.5px] text-ink-4">{t("checklist.reading")}</p>}
          {!refusal && <Textarea label={t("checklist.note")} value={note} onChange={setNote} rows={2} optional />}
          {error && <Callout tone="block">{error}</Callout>}
          {!refusal && corrections.length > 0 && <p className="m-0 text-[12.5px] text-ink-4">{t("checklist.composerHint")}</p>}
        </div>
      </div>
    </PaddedDialog>
  );
}
