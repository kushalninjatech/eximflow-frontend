"use client";

// DOC-13 Document review with AI evidence
// What the AI read from a received document: every value with its box on the page, its confidence and why it was
// left for a person; the ones to check first (lowest confidence, high stakes), J/K to move, Enter to confirm, E to
// correct. The check's findings on this document beside it, with accept / dismiss / request correction. "Read
// again" never overwrites what a person confirmed. With Document reading off this is the manual entry of DOC-05.
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatRelative } from "@/lib/format";
import { useAiFeature } from "@/lib/api/me";
import { usePermission } from "@/lib/permissions";
import { FocusBar } from "@/components/shell/focus-shell";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { ErrorPanel, StatusText } from "@/components/patterns";
import { AiLabel, AiMark } from "@/components/ai";
import { Button, Drawer, IconButton, Segmented, TextInput } from "@/components/ui";
import { IconCheckCircle, IconRefresh, IconSettings, IconSpark, IconTrash } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import {
  useAiCheckShipment,
  useDeleteThreshold,
  useDiscrepancies,
  useDocument,
  useDocumentFields,
  useExtractDocument,
  useExtraction,
  useRecordBrief,
  useReviewDocument,
  useRunShipmentCheck,
  useSetThreshold,
  useThresholds,
  type DocumentDetail,
  type FieldSignals,
} from "@/lib/api/documents";
import { EXTRACTION_TONE, allFields, canExtract, canReview, canReviewFields, evidenceBoxes, fieldId, fieldIdOfBox, firstBoxId, reviewProgress, reviewQueue, validateThreshold } from "@/lib/api/documents/logic";
import { DiscrepancyCard } from "./discrepancies";
import { ViewerSkeleton } from "./document-viewer";
import { FieldReview } from "./field-review";
import { PageViewer } from "./page-viewer";
import { docTitle, guardText, useDocT, useErrorCopy, usePerms, useTypeNames } from "./shared";

export function DocumentReviewScreen({ id }: { id: string }) {
  const t = useDocT();
  const doc = useDocument(id);
  if (doc.error)
    return (
      <div className="flex min-h-dvh flex-col">
        <FocusBar title={t("review.title")} doneHref="/documents" />
        <div className="mx-auto w-full max-w-xl p-6">
          <ErrorPanel error={doc.error} onRetry={() => doc.refetch()} />
        </div>
      </div>
    );
  if (!doc.data) return <ViewerSkeleton />;
  return <Review doc={doc.data} />;
}

function Review({ doc }: { doc: DocumentDetail }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const perms = usePerms();
  const typeName = useTypeNames();
  const reading = useAiFeature("document_reading");
  const checking = useAiFeature("document_check");
  const canTrade = usePermission("trade:write");
  const canSettings = usePermission("settings:manage");
  const generated = doc.source === "generated";
  const fields = useDocumentFields(doc.id);
  const extraction = useExtraction(generated ? null : doc.id, { enabled: reading.enabled });
  const extract = useExtractDocument(doc.id);
  const review = useReviewDocument(doc.id);
  const shipment = useRecordBrief("shipment", doc.shipment_id);
  const discrepancies = useDiscrepancies({ shipment_id: doc.shipment_id }, { enabled: !!doc.shipment_id, limit: 100 });
  const runCheck = useRunShipmentCheck(doc.shipment_id ?? "");
  const aiCheck = useAiCheckShipment(doc.shipment_id ?? "");
  const [active, setActive] = useState<string | null>(null);
  const [panel, setPanel] = useState<"fields" | "findings">("fields");
  const [pane, setPane] = useState<"pages" | "details">("details");
  const [thresholds, setThresholds] = useState(false);

  const title = docTitle(typeName(doc.document_type_code), doc);
  useBreadcrumb(title);
  const list = useMemo(() => (fields.data ? allFields(fields.data) : []), [fields.data]);
  const queue = useMemo(() => reviewQueue(list), [list]);
  const firstActive = active ?? (queue[0] ? fieldId(queue[0]) : null);
  const activeField = list.find((f) => fieldId(f) === firstActive);
  const boxes = useMemo(() => evidenceBoxes(list), [list]);
  const signals = useMemo(() => new Map<string, FieldSignals>((extraction.data?.fields ?? []).map((s) => [s.key, s])), [extraction.data]);
  const docFindings = discrepancies.items.filter((d) => d.subject_document_id === doc.id || d.subject_document_id === doc.lineage_id);
  const openFindings = docFindings.filter((d) => d.status === "open");
  const summary = fields.data?.summary;
  const progress = summary ? reviewProgress(summary) : 0;
  const pending = summary?.needs_review ?? 0;
  const run = extraction.data;
  const runningNow = run?.status === "queued" || run?.status === "running";

  const readOnlyReason = guardText(t, canReviewFields(doc, perms));
  const extractGuard = canExtract(doc, reading.enabled, perms);
  const approveGuard = canReview(doc, "approve", null, perms);
  const canApprove = approveGuard.ok && !generated && ["draft", "in_review", "discrepancy", "rejected"].includes(doc.status);

  const onAllSettled = useCallback(() => toast(t("review.allSettled"), { tone: "ok", description: canApprove ? t("review.allSettledHint") : undefined }), [toast, t, canApprove]);

  const approve = () =>
    review.mutate({ decision: "approve", reason: null }, { onSuccess: () => toast(t("viewer.approved", { title }), { tone: "ok" }), onError: (e) => toast(errorText(e), { tone: "block" }) });

  return (
    <div data-screen="DOC-13" className="flex min-h-dvh flex-col lg:h-dvh">
      <FocusBar
        title={t("review.barTitle", { title })}
        subtitle={[shipment.data?.ref, shipment.data?.party_name].filter(Boolean).join(" · ")}
        doneHref={`/documents/${doc.id}`}
        doneLabel={t("review.done")}
        actions={
          canApprove ? (
            <Button variant={pending === 0 ? "action" : "secondary"} size="md" onClick={approve} loading={review.isPending} title={pending ? t("review.approvePending", { count: pending }) : undefined} className="max-md:hidden">
              {t("viewer.approve")}
            </Button>
          ) : null
        }
      />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line-soft bg-panel px-4 py-2.5 md:px-5">
        {reading.enabled && !generated ? (
          <span className="flex min-w-0 items-center gap-2 text-[13px]">
            <AiMark size={15} className={cn(runningNow && "animate-pulse")} />
            {run ? <StatusText tone={EXTRACTION_TONE[run.status]}>{t(`extraction.${run.status}`)}</StatusText> : <span className="skeleton h-4 w-24 rounded" />}
            {run?.finished_at && <span className="text-[12px] text-ink-4">{formatRelative(run.finished_at)}</span>}
            {run?.type_conflict && <span className="text-[12px] text-warn-ink">{t("reasons.type_conflict")}</span>}
          </span>
        ) : (
          <span className="text-[13px] text-ink-3">{generated ? t("review.generatedNote") : t("guards.ai_off")}</span>
        )}
        {summary && summary.total > 0 && (
          <span className="flex min-w-[180px] flex-1 items-center gap-2.5 md:max-w-[320px]">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={t("review.progress")}>
              <span className="block h-full rounded-full bg-ok transition-[width] duration-300" style={{ width: `${progress}%` }} />
            </span>
            <span className="shrink-0 text-[12.5px] text-ink-3 tabular">{pending ? t("review.toCheck", { count: pending }) : t("review.nothingToCheck")}</span>
          </span>
        )}
        <span className="ms-auto flex flex-wrap items-center gap-1.5">
          {reading.enabled && !generated && (
            <Button
              size="sm"
              variant="ghost"
              icon={<IconRefresh size={14} />}
              loading={extract.isPending || runningNow}
              disabled={!extractGuard.ok}
              title={guardText(t, extractGuard) ?? t("review.readAgainHint")}
              onClick={() => extract.mutate(undefined, { onSuccess: () => toast(t("review.readingAgain")), onError: (e) => toast(errorText(e), { tone: "block" }) })}
            >
              {t("review.readAgain")}
            </Button>
          )}
          {doc.shipment_id && canTrade && (
            checking.enabled ? (
              <Button
                size="sm"
                variant="ai"
                icon={<IconSpark size={14} />}
                loading={aiCheck.isPending}
                onClick={() =>
                  aiCheck.mutate(undefined, {
                    onSuccess: (w) => {
                      const drafted = w.corrections.filter((c) => c.approval_id).length;
                      toast(t("review.aiChecked", { open: w.check_run.blocking_count + w.check_run.warning_count }), { description: drafted ? t("review.aiDrafted", { count: drafted }) : undefined });
                      setPanel("findings");
                    },
                    onError: (e) => toast(errorText(e), { tone: "block" }),
                  })
                }
              >
                {t("review.checkWithAi")}
              </Button>
            ) : (
              <Button size="sm" variant="secondary" loading={runCheck.isPending} onClick={() => runCheck.mutate(undefined, { onSuccess: (r) => (toast(t("review.checked", { count: r.blocking_count + r.warning_count })), setPanel("findings")), onError: (e) => toast(errorText(e), { tone: "block" }) })}>
                {t("review.runCheck")}
              </Button>
            )
          )}
          {canSettings && reading.enabled && <IconButton label={t("thresholds.open")} icon={<IconSettings size={15} />} onClick={() => setThresholds(true)} />}
        </span>
      </div>

      <div className="flex justify-center border-b border-line-soft bg-panel px-4 py-2 lg:hidden">
        <Segmented<"pages" | "details">
          value={pane}
          onChange={setPane}
          label={t("viewer.pane")}
          items={[
            { key: "pages", label: t("viewer.panePages") },
            { key: "details", label: t("review.paneFields"), count: pending || undefined },
          ]}
        />
      </div>

      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3 bg-canvas p-3 max-lg:min-h-[70dvh] lg:grid-cols-[minmax(0,1fr)_minmax(400px,480px)] ultra:grid-cols-[minmax(0,1fr)_560px]">
        <div className={cn("flex min-h-0 min-w-0", pane !== "pages" && "max-lg:hidden")}>
          <PageViewer
            title={t("viewer.pagesOf", { title })}
            pages={doc.pages}
            loading={doc.render_status === "pending" || doc.render_status === "rendering"}
            boxes={boxes}
            activeBox={activeField ? firstBoxId(activeField) : null}
            onBoxClick={(b) => {
              setActive(fieldIdOfBox(b));
              setPanel("fields");
              setPane("details");
            }}
            className="flex-1"
          />
        </div>
        <section aria-label={t("review.panel")} className={cn("flex min-h-0 min-w-0 flex-col overflow-hidden rounded-card border border-hairline bg-panel shadow-raise", pane !== "details" && "max-lg:hidden")}>
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-line-soft px-3 py-2">
            <Segmented<"fields" | "findings">
              value={panel}
              onChange={setPanel}
              label={t("review.panel")}
              size="sm"
              items={[
                { key: "fields", label: t("review.fieldsTab"), count: pending || undefined },
                { key: "findings", label: t("review.findingsTab"), count: openFindings.length || undefined },
              ]}
            />
            {activeField && panel === "fields" && <span className="truncate text-[12px] text-ink-4 max-md:hidden">{t("review.keysHint")}</span>}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto">
            {panel === "fields" ? (
              fields.error ? (
                <ErrorPanel error={fields.error} onRetry={() => fields.refetch()} compact />
              ) : !fields.data || (runningNow && list.length === 0) ? (
                <div className="flex flex-col gap-2 p-4" aria-busy="true">
                  {runningNow && (
                    <p className="m-0 flex items-center gap-2 text-[13px] text-ink-3">
                      <AiMark size={14} className="animate-pulse" />
                      {t("review.reading")}
                    </p>
                  )}
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <span key={i} className="skeleton h-12 rounded-control" aria-hidden="true" />
                  ))}
                </div>
              ) : (
                <FieldReview
                  documentId={doc.id}
                  fields={fields.data}
                  readOnlyReason={readOnlyReason}
                  ai={reading.enabled}
                  mode="review"
                  signals={signals}
                  activeId={firstActive}
                  onActive={setActive}
                  onAllSettled={onAllSettled}
                />
              )
            ) : (
              <div className="flex flex-col gap-2 p-3">
                {!doc.shipment_id ? (
                  <p className="m-0 py-6 text-center text-[13px] text-ink-4">{t("viewer.noShipment")}</p>
                ) : docFindings.length === 0 ? (
                  <p className="m-0 flex items-center justify-center gap-2 py-6 text-[13px] text-ok-ink">
                    <IconCheckCircle size={15} />
                    {t("review.noFindings")}
                  </p>
                ) : (
                  docFindings.map((d) => <DiscrepancyCard key={d.id} d={d} issuerPartyId={doc.issuer_party_id} />)
                )}
                {doc.shipment_id && (
                  <Link href={`/shipments/${doc.shipment_id}/consistency`} className="mt-1 self-start text-[12.5px] font-medium text-action hover:underline">
                    {t("review.compareAll")}
                  </Link>
                )}
              </div>
            )}
          </div>
          {canApprove && (
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line-soft bg-panel px-3 py-2 md:hidden">
              <span className="text-[12.5px] text-ink-3">{pending ? t("review.toCheck", { count: pending }) : t("review.nothingToCheck")}</span>
              <Button variant={pending === 0 ? "action" : "secondary"} onClick={approve} loading={review.isPending}>
                {t("viewer.approve")}
              </Button>
            </div>
          )}
        </section>
      </main>
      {thresholds && <ThresholdsDrawer onClose={() => setThresholds(false)} />}
    </div>
  );
}

/** Admins: the confidence below which a value is left for a person, per field. */
function ThresholdsDrawer({ onClose }: { onClose: () => void }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const list = useThresholds();
  const set = useSetThreshold();
  const del = useDeleteThreshold();
  const [editing, setEditing] = useState<Record<string, string>>({});
  return (
    <Drawer open onClose={onClose} title={t("thresholds.title")} description={t("thresholds.description")}>
      <div className="flex flex-col p-4">
        {list.error ? (
          <ErrorPanel error={list.error} onRetry={() => list.refetch()} compact />
        ) : !list.data ? (
          <span className="skeleton h-40 rounded-card" aria-hidden="true" />
        ) : list.data.length === 0 ? (
          <p className="m-0 text-[13px] text-ink-4">{t("thresholds.empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-line-soft rounded-card border border-hairline p-0">
            {list.data.map((th) => {
              const v = editing[th.field_key] ?? th.threshold;
              const problem = validateThreshold(v);
              return (
                <li key={th.id} className="flex flex-wrap items-end gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1">
                    <span className="mono block truncate text-[12.5px] text-ink">{th.field_key}</span>
                    <span className="block text-[12px] text-ink-4">
                      {th.method === "calibrated" ? t("thresholds.calibrated", { support: th.support ?? 0, precision: th.calibrated_precision ?? "" }) : t("thresholds.manual")}
                    </span>
                  </span>
                  <form
                    noValidate
                    className="flex items-end gap-1.5"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (problem) return;
                      set.mutate({ fieldKey: th.field_key, body: { threshold: v, note: null }, version: th.version }, { onSuccess: () => toast(t("thresholds.saved", { field: th.field_key })), onError: (er) => toast(errorText(er), { tone: "block" }) });
                    }}
                  >
                    <TextInput label={t("thresholds.value")} labelHidden value={v} onChange={(x) => setEditing((s) => ({ ...s, [th.field_key]: x }))} mono className="w-20" error={problem ? t("thresholds.range") : undefined} inputMode="decimal" />
                    <Button size="sm" variant="secondary" type="submit" disabled={v === th.threshold}>
                      {t("thresholds.save")}
                    </Button>
                    <IconButton label={t("thresholds.reset", { field: th.field_key })} icon={<IconTrash size={14} />} onClick={() => del.mutate(th.field_key, { onError: (er) => toast(errorText(er), { tone: "block" }) })} />
                  </form>
                </li>
              );
            })}
          </ul>
        )}
        <p className="m-0 mt-3 flex items-start gap-1.5 text-[12px] leading-[17px] text-ink-4">
          <AiLabel size="xs">{t("thresholds.noteLabel")}</AiLabel>
          {t("thresholds.note")}
        </p>
      </div>
    </Drawer>
  );
}
