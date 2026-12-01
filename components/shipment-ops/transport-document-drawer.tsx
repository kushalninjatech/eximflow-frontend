// SHP-14 Transport document
"use client";

import { StatusText } from "@/components/patterns";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useAiFeature } from "@/lib/api/me";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ShipmentFacts } from "@/lib/api/shipment-ops/facts";
import type { Booking } from "@/lib/api/bookings";
import {
  BL_FORMS,
  STATUS_ORDER,
  defaultReleaseMethod,
  defaultTypeForMode,
  documentCode,
  editableFields,
  formatAwbNumber,
  freightTermsForIncoterm,
  issueNeedsNumber,
  lcConflicts,
  nextAction,
  releaseMethodsFor,
  statusStep,
  statusTone,
  updateResetsApproval,
  useApproveTransportDraft,
  useCreateTransportDocument,
  useIssueTransportDocument,
  useReleaseTransportDocument,
  useTransportDocuments,
  useUpdateTransportDocument,
  validateAwbNumber,
  validateCreate,
  type BlForm,
  type FreightTerms,
  type ReleaseMethod,
  type TransportDocument,
  type TransportDocumentLevel,
  type TransportDocumentType,
  type TransportDocumentUpdate,
} from "@/lib/api/transport-documents";
import { AiLabel, AiMark, DraftWithAiButton } from "@/components/ai";
import { Button, Callout, DateInput, DateTimeInput, Drawer, NumberInput, Segmented, Select, TextInput, Textarea, useToast } from "@/components/ui";
import { IconExternal, IconLock } from "@/components/ui/icons";
import { Stepper, errorCode, useOpsErrorText, useOpsT, useOpsWrite, type OpsT, useOpsCanWrite } from "./shared";

const TYPES: TransportDocumentType[] = ["BL", "AWB", "CMR", "CIM"];
const today = () => new Date().toISOString().slice(0, 10);

function numberError(t: OpsT, type: TransportDocumentType, n: string | null | undefined): string | undefined {
  if (!n || type !== "AWB") return undefined;
  const c = validateAwbNumber(n);
  if (c.ok) return undefined;
  return c.code === "check_digit" ? t("td.awbCheck", { expected: c.expected ?? 0 }) : t("td.awbFormat");
}

function count(v: number | null | undefined): string {
  return v === null || v === undefined ? "" : String(v);
}

export function TransportDocumentDrawer({ facts, documentId, booking, onClose }: { facts: ShipmentFacts; documentId: string | null; booking: Booking | null; onClose: () => void }) {
  const t = useOpsT();
  const list = useTransportDocuments(facts.id);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const id = documentId ?? createdId;
  const doc = id ? (list.data ?? []).find((d) => d.id === id) ?? null : null;
  return (
    <Drawer open onClose={onClose} size="md" title={doc ? `${documentCode(doc)}${doc.number ? ` ${doc.document_type_code === "AWB" ? formatAwbNumber(doc.number) : doc.number}` : ""}` : t("td.newTitle")} description={facts.ref}>
      {doc ? <Existing facts={facts} doc={doc} /> : id ? <div className="m-5 h-40 animate-pulse rounded-card bg-subtle" /> : <CreateForm facts={facts} booking={booking} onCreated={setCreatedId} onCancel={onClose} />}
    </Drawer>
  );
}

/* ------------------------------------------------------------------ create */

function CreateForm({ facts, booking, onCreated, onCancel }: { facts: ShipmentFacts; booking: Booking | null; onCreated: (id: string) => void; onCancel: () => void }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const create = useCreateTransportDocument(facts.id);
  const [type, setType] = useState<TransportDocumentType>(defaultTypeForMode(facts.mode));
  const [level, setLevel] = useState<TransportDocumentLevel>("master");
  const [number, setNumber] = useState("");
  const [blForm, setBlForm] = useState<BlForm | "">(facts.lc && /to the order/i.test(facts.lc.consignee_wording) ? "order" : "");
  const [freight, setFreight] = useState<FreightTerms | "">(facts.freight_terms ?? freightTermsForIncoterm(facts.incoterm) ?? "");
  const [originals, setOriginals] = useState(type === "BL" ? String(facts.lc?.originals_required ?? 3) : "");
  const [copies, setCopies] = useState("");
  const [notes, setNotes] = useState("");
  const [tried, setTried] = useState(false);
  const body = {
    document_type_code: type,
    level,
    number: number.trim() || null,
    bl_form: type === "BL" && blForm ? blForm : null,
    freight_terms: freight || null,
    originals_count: originals ? Number(originals) : null,
    copies_count: copies ? Number(copies) : null,
    notes: notes.trim() || null,
    booking_id: booking?.id ?? null,
  };
  const issues = validateCreate(body);
  const save = async () => {
    setTried(true);
    if (issues.length) return;
    try {
      const r = await write.run((ifMatch) => create.mutateAsync({ body, opts: { ifMatch } }));
      if (r) {
        toast(t("td.created", { code: documentCode(r.data) }), { tone: "ok" });
        onCreated(r.data.id);
      }
    } catch (e) {
      toast(errorText(e), { tone: "block" });
    }
  };
  return (
    <div className="flex flex-col gap-5 px-5 py-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="m-0 min-w-0 flex-1 text-[13px] text-ink-3">{t("td.createHelp")}</p>
        <DraftWithAiButton
          formKind="bl_draft"
          feature="document_reading"
          subject={{ type: "shipment", id: facts.id }}
          current={{ number, bl_form: blForm, freight_terms: freight, originals_count: originals, copies_count: copies }}
          size="sm"
          label={type === "AWB" ? t("ai.readAwbDraft") : t("ai.readBlDraft")}
          onApply={(vals) => {
            for (const [k, x] of Object.entries(vals)) {
              const val = x === null || x === undefined ? "" : String(x);
              if (k === "document_type_code" && TYPES.includes(val as TransportDocumentType)) setType(val as TransportDocumentType);
              else if (k === "number") setNumber(val);
              else if (k === "bl_form") setBlForm(val as BlForm);
              else if (k === "freight_terms") setFreight(val as FreightTerms);
              else if (k === "originals_count") setOriginals(val);
              else if (k === "copies_count") setCopies(val);
            }
          }}
        />
      </div>
      <Segmented label={t("td.type")} value={type} onChange={(x) => setType(x)} items={TYPES.map((k) => ({ key: k, label: k }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t("td.level")} value={level} onChange={(x) => setLevel(x as TransportDocumentLevel)} options={[{ value: "master", label: t("td.levelMaster") }, { value: "house", label: t("td.levelHouse") }]} />
        <TextInput label={t("td.number")} value={number} onChange={setNumber} mono optional error={tried ? numberError(t, type, number) : undefined} hint={type === "AWB" ? t("td.awbHint") : undefined} />
        {type === "BL" && <Select label={t("td.blForm")} value={blForm} onChange={(x) => setBlForm(x as BlForm)} options={BL_FORMS.map((f) => ({ value: f, label: t(`transportDocument.blForm.${f}`) }))} placeholder={t("td.choose")} />}
        <Select label={t("td.freight")} value={freight} onChange={(x) => setFreight(x as FreightTerms)} options={[{ value: "prepaid", label: t("td.prepaid") }, { value: "collect", label: t("td.collect") }]} placeholder={t("td.choose")} />
        <NumberInput label={t("td.originals")} value={originals} onChange={setOriginals} scale={0} min="0" max="99" steppers />
        <NumberInput label={t("td.copies")} value={copies} onChange={setCopies} scale={0} min="0" max="99" steppers optional />
      </div>
      <Textarea label={t("td.notes")} value={notes} onChange={setNotes} rows={2} optional />
      <div className="flex justify-end gap-2 border-t border-hairline pt-4 max-md:flex-col-reverse">
        <Button variant="secondary" onClick={onCancel}>
          {t("actions.cancel")}
        </Button>
        <Button variant="primary" onClick={save} loading={create.isPending}>
          {t("td.recordDraftOf", { code: type })}
        </Button>
      </div>
      {write.dialog}
    </div>
  );
}

/* ------------------------------------------------------------------ existing */

function Existing({ facts, doc }: { facts: ShipmentFacts; doc: TransportDocument }) {
  const t = useOpsT();
  const canWrite = useOpsCanWrite(facts);
  const action = nextAction(doc.status);
  const steps = STATUS_ORDER.map((s) => t(`transportDocument.status.${s}`));
  const lc = facts.lc ? { originals_required: facts.lc.originals_required, to_order: /to the order/i.test(facts.lc.consignee_wording) } : null;
  const conflicts = lcConflicts(doc, lc, facts.incoterm);
  return (
    <div className="flex flex-col gap-6 px-5 py-5">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <StatusText tone={statusTone(doc.status)}>{doc.status_label || t(`transportDocument.status.${doc.status}`)}</StatusText>
          {doc.draft_document_id && (
            <Link href={`/documents/${doc.draft_document_id}`} className="inline-flex items-center gap-1 text-[13px] font-medium text-action max-md:min-h-11">
              {t("td.openDraft")}
              <IconExternal size={12} />
            </Link>
          )}
        </div>
        <Stepper steps={steps} current={doc.status === "released" ? STATUS_ORDER.length : statusStep(doc.status) + 1} label={t("td.progress")} />
      </div>

      {conflicts.length > 0 && (
        <Callout tone="warn" title={t("td.lcHints")}>
          <ul className="m-0 list-disc ps-4">
            {conflicts.map((c) => (
              <li key={c}>{t(`td.conflict.${c}`, { originals: facts.lc?.originals_required ?? 0 })}</li>
            ))}
          </ul>
        </Callout>
      )}

      {canWrite && action === "approve_draft" && <ApproveStep facts={facts} doc={doc} />}
      {canWrite && action === "issue" && <IssueStep facts={facts} doc={doc} />}
      {canWrite && action === "release" && <ReleaseStep facts={facts} doc={doc} />}
      {doc.status === "released" && (
        <Callout tone="ok" title={t("td.releasedTitle")}>
          {[doc.release_method ? t(`transportDocument.releaseMethod.${doc.release_method}`) : null, doc.release_reference, doc.released_at ? formatDate(doc.released_at, { day: "numeric", month: "short", year: "numeric" }) : null].filter(Boolean).join(" · ")}
        </Callout>
      )}

      <Details facts={facts} doc={doc} canWrite={canWrite} />
    </div>
  );
}

function StepCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-4 rounded-card border border-action/30 bg-action-tint/40 p-4">
      <h3 className="m-0 text-[14px] font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function ApproveStep({ facts, doc }: { facts: ShipmentFacts; doc: TransportDocument }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const approve = useApproveTransportDraft(facts.id);
  const ai = useAiFeature("document_check");
  const [findings, setFindings] = useState<string[] | null>(null);
  const [checking, setChecking] = useState(false);
  const check = () => {
    setChecking(true);
    // The document check compares the draft with the SI, invoice, packing list and LC (DOC-09). Mock: LC and
    // Incoterm hints plus the SI's consignee wording.
    window.setTimeout(() => {
      const out: string[] = [];
      const lc = facts.lc ? { originals_required: facts.lc.originals_required, to_order: /to the order/i.test(facts.lc.consignee_wording) } : null;
      for (const c of lcConflicts(doc, lc, facts.incoterm)) out.push(t(`td.conflict.${c}`, { originals: facts.lc?.originals_required ?? 0 }));
      if (facts.ref === "EXP-0409") out.push(t("td.finding.consignee"), t("td.finding.netWeight"));
      setFindings(out);
      setChecking(false);
    }, 600);
  };
  return (
    <StepCard title={t("td.step.approve")}>
      <p className="m-0 text-[13px] text-ink-3">{t("td.approveHelp")}</p>
      {ai.enabled && (
        <div className="rounded-control border border-hairline bg-panel p-3">
          {findings === null ? (
            <Button variant="ai" size="sm" onClick={check} loading={checking}>
              {t("td.checkDraft")}
            </Button>
          ) : (
            <div className="flex flex-col gap-2" role="status">
              <AiLabel>{t("td.checkResult")}</AiLabel>
              {findings.length ? (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[13px]">
                  {findings.map((f) => (
                    <li key={f} className="flex gap-2">
                      <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-block" aria-hidden="true" />
                      {f}
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="flex items-center gap-2 text-[13px] text-ok-ink">
                  <AiMark size={14} />
                  {t("td.checkClean")}
                </span>
              )}
            </div>
          )}
        </div>
      )}
      <Button
        variant="primary"
        loading={approve.isPending}
        onClick={async () => {
          try {
            const r = await write.run((ifMatch) => approve.mutateAsync({ id: doc.id, opts: { ifMatch } }));
            if (r) toast(t("td.approved"), { tone: "ok" });
          } catch (e) {
            toast(errorText(e), { tone: "block" });
          }
        }}
      >
        {t("transportDocument.action.approve_draft")}
      </Button>
      {write.dialog}
    </StepCard>
  );
}

function IssueStep({ facts, doc }: { facts: ShipmentFacts; doc: TransportDocument }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const issue = useIssueTransportDocument(facts.id);
  const [number, setNumber] = useState(doc.number ?? "");
  const [issueDate, setIssueDate] = useState<string | null>(today());
  const [place, setPlace] = useState(doc.place_of_issue ?? (facts.pol.name || ""));
  const [onBoard, setOnBoard] = useState<string | null>(doc.on_board_date ?? today());
  const [originals, setOriginals] = useState(count(doc.originals_count));
  const [tried, setTried] = useState(false);
  const [server, setServer] = useState<string | null>(null);
  const needNumber = issueNeedsNumber(doc, number.trim());
  const numErr = numberError(t, doc.document_type_code, number);
  const go = async () => {
    setTried(true);
    setServer(null);
    if (needNumber || numErr || !issueDate) return;
    try {
      const r = await write.run((ifMatch) =>
        issue.mutateAsync({ id: doc.id, body: { issue_date: issueDate, number: number.trim() || null, place_of_issue: place || null, on_board_date: onBoard, originals_count: originals ? Number(originals) : null }, opts: { ifMatch } }),
      );
      if (r) toast(t("td.issued"), { tone: "ok" });
    } catch (e) {
      const code = errorCode(e);
      setServer(code === "number_required" ? t("td.numberRequired") : errorText(e));
    }
  };
  return (
    <StepCard title={t("td.step.issue")}>
      {server && <Callout tone="block">{server}</Callout>}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput label={t("td.number")} value={number} onChange={setNumber} mono required={!doc.number} error={tried ? (needNumber ? t("td.numberRequired") : numErr) : undefined} />
        <DateInput label={t("td.issueDate")} value={issueDate} onChange={setIssueDate} required error={tried && !issueDate ? t("td.issueDateRequired") : undefined} />
        <TextInput label={t("td.placeOfIssue")} value={place} onChange={setPlace} />
        {doc.document_type_code === "BL" && <DateInput label={t("td.onBoard")} value={onBoard} onChange={setOnBoard} />}
        {doc.document_type_code === "BL" && <NumberInput label={t("td.originals")} value={originals} onChange={setOriginals} scale={0} min="0" max="99" steppers />}
      </div>
      <Button variant="primary" onClick={go} loading={issue.isPending}>
        {t("transportDocument.action.issue")}
      </Button>
      {write.dialog}
    </StepCard>
  );
}

function ReleaseStep({ facts, doc }: { facts: ShipmentFacts; doc: TransportDocument }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const release = useReleaseTransportDocument(facts.id);
  const methods = releaseMethodsFor(doc);
  const [method, setMethod] = useState<ReleaseMethod>(defaultReleaseMethod(doc, facts.lc ? "lc" : "open"));
  const [reference, setReference] = useState("");
  const [at, setAt] = useState<string | null>(new Date().toISOString());
  const go = async () => {
    try {
      const r = await write.run((ifMatch) => release.mutateAsync({ id: doc.id, body: { method, reference: reference.trim() || null, released_at: at }, opts: { ifMatch } }));
      if (r) toast(t("td.releasedToast", { method: t(`transportDocument.releaseMethod.${method}`) }), { tone: "ok" });
    } catch (e) {
      toast(errorText(e), { tone: "block" });
    }
  };
  return (
    <StepCard title={t("td.step.release")}>
      {facts.lc && <p className="m-0 text-[13px] text-ink-3">{t("td.releaseLcHint", { bank: facts.lc.issuing_bank })}</p>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label={t("td.releaseMethod")} value={method} onChange={(x) => setMethod(x as ReleaseMethod)} options={methods.map((m) => ({ value: m, label: t(`transportDocument.releaseMethod.${m}`) }))} />
        <TextInput label={t("td.releaseReference")} value={reference} onChange={setReference} mono optional hint={method === "originals_couriered" ? t("td.courierHint") : undefined} />
        <DateTimeInput label={t("td.releasedAt")} value={at} onChange={setAt} />
      </div>
      <Button variant="primary" onClick={go} loading={release.isPending}>
        {t("transportDocument.action.release")}
      </Button>
      {write.dialog}
    </StepCard>
  );
}

function Details({ facts, doc, canWrite }: { facts: ShipmentFacts; doc: TransportDocument; canWrite: boolean }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const update = useUpdateTransportDocument(facts.id);
  const editable = editableFields(doc);
  const can = (k: string) => canWrite && (editable === "all" || editable.includes(k));
  const initial = useMemo(
    () => ({
      number: doc.number ?? "",
      bl_form: doc.bl_form ?? "",
      freight_terms: doc.freight_terms ?? "",
      originals_count: count(doc.originals_count),
      copies_count: count(doc.copies_count),
      amendment_notes: doc.amendment_notes ?? "",
      notes: doc.notes ?? "",
    }),
    [doc],
  );
  const [v, setV] = useState(initial);
  const patch: TransportDocumentUpdate = {};
  if (v.number !== initial.number) patch.number = v.number.trim() || null;
  if (v.bl_form !== initial.bl_form) patch.bl_form = (v.bl_form || null) as BlForm | null;
  if (v.freight_terms !== initial.freight_terms) patch.freight_terms = (v.freight_terms || null) as FreightTerms | null;
  if (v.originals_count !== initial.originals_count) patch.originals_count = v.originals_count ? Number(v.originals_count) : null;
  if (v.copies_count !== initial.copies_count) patch.copies_count = v.copies_count ? Number(v.copies_count) : null;
  if (v.amendment_notes !== initial.amendment_notes) patch.amendment_notes = v.amendment_notes || null;
  if (v.notes !== initial.notes) patch.notes = v.notes || null;
  const dirty = Object.keys(patch).length > 0;
  const resets = updateResetsApproval(doc, patch);
  const hint = freightTermsForIncoterm(facts.incoterm);
  const save = async () => {
    try {
      const r = await write.run((ifMatch) => update.mutateAsync({ id: doc.id, body: patch, opts: { ifMatch } }));
      if (r) toast(resets ? t("td.savedBackToDraft") : t("td.saved"), { tone: resets ? "warn" : "ok" });
    } catch (e) {
      toast(errorText(e), { tone: "block" });
    }
  };
  const set = (k: keyof typeof v) => (x: string) => setV((p) => ({ ...p, [k]: x }));
  return (
    <section className="flex flex-col gap-4" aria-labelledby="td-details">
      <div className="flex items-center justify-between gap-2">
        <h3 id="td-details" className="m-0 text-[14px] font-semibold">
          {t("td.details")}
        </h3>
        {editable !== "all" && (
          <span className="inline-flex items-center gap-1 text-[12.5px] text-ink-4">
            <IconLock size={12} />
            {t("td.lockedAfterIssue")}
          </span>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <TextInput label={t("td.number")} value={v.number} onChange={set("number")} mono disabled={!can("number")} error={numberError(t, doc.document_type_code, v.number)} />
        {doc.document_type_code === "BL" && <Select label={t("td.blForm")} value={v.bl_form} onChange={set("bl_form")} disabled={!can("bl_form")} options={BL_FORMS.map((f) => ({ value: f, label: t(`transportDocument.blForm.${f}`) }))} placeholder={t("td.choose")} />}
        <Select
          label={t("td.freight")}
          value={v.freight_terms}
          onChange={set("freight_terms")}
          disabled={!can("freight_terms")}
          options={[{ value: "prepaid", label: t("td.prepaid") }, { value: "collect", label: t("td.collect") }]}
          placeholder={t("td.choose")}
          hint={hint ? t("td.freightHint", { incoterm: facts.incoterm, terms: hint === "prepaid" ? t("td.prepaid") : t("td.collect") }) : undefined}
        />
        <NumberInput label={t("td.originals")} value={v.originals_count} onChange={set("originals_count")} scale={0} min="0" max="99" disabled={!can("originals_count")} />
        <NumberInput label={t("td.copies")} value={v.copies_count} onChange={set("copies_count")} scale={0} min="0" max="99" disabled={!can("copies_count")} />
      </div>
      <Textarea label={t("td.amendments")} value={v.amendment_notes} onChange={set("amendment_notes")} rows={2} disabled={!can("amendment_notes")} optional />
      <Textarea label={t("td.notes")} value={v.notes} onChange={set("notes")} rows={2} disabled={!can("notes")} optional />
      {resets && <Callout tone="warn">{t("td.resetsApproval")}</Callout>}
      {canWrite && (
        <div className={cn("flex justify-end", !dirty && "opacity-60")}>
          <Button variant="secondary" onClick={save} disabled={!dirty} loading={update.isPending}>
            {t("td.saveDetails")}
          </Button>
        </div>
      )}
      {write.dialog}
    </section>
  );
}
