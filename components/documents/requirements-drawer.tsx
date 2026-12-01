"use client";

// DOC-12 Required documents editor
// For one shipment: every document the country-pack rules ask for (and those added by hand), overdue first; set the
// owner, due date and note; add a document the rules don't ask for; mark one not needed with a reason, or needed
// after all; refresh from the rules. Names and reasons come from the packs; nothing assumes a country.
import Link from "next/link";
import { useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { formatDate } from "@/lib/format";
import { usePermission } from "@/lib/permissions";
import { useMembers } from "@/lib/api/reference";
import { ErrorPanel, StatusText } from "@/components/patterns";
import { Button, DateInput, Drawer, Select, Tag, TextInput, Textarea, UserPicker, type Option } from "@/components/ui";
import { IconChevronDown, IconPlus, IconRefresh, IconUser } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import {
  useAddRequirement,
  useDocumentTypes,
  useRecordBrief,
  useRefreshRequirements,
  useShipmentRequirements,
  useUnwaiveRequirement,
  useUpdateRequirement,
  useWaiveRequirement,
  type Provider,
  type RequiredDocument,
  type RequirementLevel,
  type RequirementStage,
} from "@/lib/api/documents";
import { REQUIRED_DOC_TONE, refusedFields, sortForEditor, validateCreate, validateWaive } from "@/lib/api/documents/logic";
import { useDocT, useErrorCopy, useTypeNames } from "./shared";

const STAGES: RequirementStage[] = ["planning", "booking", "docs", "customs", "at_sea", "arrived", "payment"];
const PROVIDERS: Provider[] = ["us", "supplier", "buyer", "forwarder", "carrier", "broker", "authority", "inspection_agency", "insurer", "bank"];
const LEVELS: RequirementLevel[] = ["mandatory", "conditional"];

const dateOnly = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : null);
const toIso = (d: string | null) => (d ? `${d}T12:00:00Z` : null);

export function RequirementsDrawer({ open, onClose, shipmentId }: { open: boolean; onClose: () => void; shipmentId: string }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const canEdit = usePermission("trade:write");
  const typeName = useTypeNames();
  const brief = useRecordBrief("shipment", shipmentId);
  const id = brief.data?.id ?? shipmentId;
  const req = useShipmentRequirements(id);
  const refresh = useRefreshRequirements(id);
  const [adding, setAdding] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);

  const rows = useMemo(() => sortForEditor(req.data?.documents ?? []), [req.data]);
  const counts = req.data?.counts as Record<string, number> | undefined;

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="md"
      title={t("required.title")}
      description={brief.data ? t("required.description", { ref: brief.data.ref, party: brief.data.party_name ?? "" }) : undefined}
      actions={
        canEdit ? (
          <Button
            size="sm"
            variant="ghost"
            icon={<IconRefresh size={14} />}
            loading={refresh.isPending}
            onClick={() => refresh.mutate(undefined, { onSuccess: () => toast(t("required.refreshed")), onError: (e) => toast(errorText(e), { tone: "block" }) })}
          >
            {t("required.refresh")}
          </Button>
        ) : null
      }
    >
      <div className="flex flex-col gap-4 p-4 md:p-5">
        {req.error ? (
          <ErrorPanel error={req.error} onRetry={() => req.refetch()} compact />
        ) : !req.data ? (
          <div className="flex flex-col gap-2" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} className="skeleton h-14 rounded-card" />
            ))}
          </div>
        ) : (
          <>
            <dl className="m-0 grid grid-cols-4 gap-2 max-md:grid-cols-2">
              {(["missing", "in_review", "approved", "overdue"] as const).map((k) => (
                <div key={k} className="rounded-card border border-hairline bg-subtle px-3 py-2">
                  <dt className="text-[12px] text-ink-4">{t(`required.counts.${k}`)}</dt>
                  <dd className={cn("m-0 text-[18px] font-semibold tabular", k === "overdue" && (counts?.overdue ?? 0) > 0 ? "text-block-ink" : "text-ink")}>{counts?.[k] ?? 0}</dd>
                </div>
              ))}
            </dl>
            {req.data.outstanding_for_customs.length > 0 && (
              <p className="m-0 rounded-control border border-warn-line bg-warn-tint px-3 py-2 text-[13px] leading-[18px] text-warn-ink">
                {t("required.customsOutstanding", { list: req.data.outstanding_for_customs.map(typeName).join(", ") })}
              </p>
            )}

            <ul className="m-0 flex list-none flex-col gap-2 p-0" aria-label={t("required.listLabel")}>
              {rows.map((r) => (
                <RequirementRow key={r.document_type_code} row={r} shipmentId={id} canEdit={canEdit} open={openRow === r.document_type_code} onToggle={() => setOpenRow((o) => (o === r.document_type_code ? null : r.document_type_code))} />
              ))}
            </ul>

            {canEdit &&
              (adding ? (
                <AddRequirement shipmentId={id} existing={rows} onDone={() => setAdding(false)} />
              ) : (
                <Button variant="dashed" icon={<IconPlus size={14} />} onClick={() => setAdding(true)} className="self-start">
                  {t("required.add")}
                </Button>
              ))}
            {req.data.rules_source && <p className="m-0 text-[12px] text-ink-4">{t("required.rulesSource", { source: req.data.rules_source, when: req.data.computed_at ? formatDate(req.data.computed_at) : "" })}</p>}
          </>
        )}
      </div>
    </Drawer>
  );
}

function RequirementRow({ row: r, shipmentId, canEdit, open, onToggle }: { row: RequiredDocument; shipmentId: string; canEdit: boolean; open: boolean; onToggle: () => void }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const members = useMembers();
  const update = useUpdateRequirement(shipmentId);
  const waive = useWaiveRequirement(shipmentId);
  const unwaive = useUnwaiveRequirement(shipmentId);
  const [waiving, setWaiving] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState<string | null>(null);
  const owner = members.data?.find((m) => m.user_id === r.owner_user_id);
  const reasons = (r.reasons as { rule_name?: string; pack_code?: string; pack_version?: number }[]).filter((x) => x.rule_name);
  const fail = (e: unknown) => toast(errorText(e), { tone: "block" });

  const save = (body: Parameters<typeof update.mutate>[0]["body"]) => {
    const refused = refusedFields(r, body);
    if (refused.length) return toast(t("requirements.problems.rule_field"), { tone: "warn" });
    update.mutate({ code: r.document_type_code, body }, { onError: fail });
  };

  return (
    <li className={cn("rounded-card border bg-panel transition-shadow", open ? "border-line shadow-raise" : "border-hairline", r.status === "waived" && "bg-subtle")}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-3 rounded-card px-3.5 py-3 text-start hover:bg-hover/60 max-md:min-h-14">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("text-[13.5px] font-medium", r.status === "waived" ? "text-ink-3 line-through decoration-ink-5" : "text-ink")}>{r.name}</span>
            {r.added_manually && <Tag>{t("required.manual")}</Tag>}
            {r.level === "conditional" && <Tag>{t("required.levels.conditional")}</Tag>}
            {r.blocks_customs && r.status !== "approved" && r.status !== "waived" && <Tag>{t("required.blocksCustoms")}</Tag>}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-4">
            <span>{t(`required.providers.${r.provider}`)}</span>
            <span>{t("required.neededBy", { stage: t(`required.stages.${r.needed_by_stage}`) })}</span>
            {r.due_at && <span className={cn(r.overdue && "font-medium text-block-ink")}>{r.overdue ? t("required.overdue", { date: formatDate(r.due_at) }) : t("required.due", { date: formatDate(r.due_at) })}</span>}
            {owner && (
              <span className="inline-flex items-center gap-1">
                <IconUser size={12} />
                {owner.full_name ?? owner.email}
              </span>
            )}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <StatusText tone={REQUIRED_DOC_TONE[r.status]}>{t(`requiredStatus.${r.status}`)}</StatusText>
          <IconChevronDown size={14} className={cn("text-ink-4 transition-transform", open && "rotate-180")} />
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-3 border-t border-line-soft px-3.5 pb-3.5 pt-3">
          {reasons.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12.5px] text-ink-3">
              {reasons.map((x, i) => (
                <li key={i}>{t("required.reason", { rule: x.rule_name ?? "", pack: x.pack_code ?? "", version: x.pack_version ?? 1 })}</li>
              ))}
            </ul>
          )}
          {r.status === "waived" && r.waived_reason && <p className="m-0 text-[12.5px] text-ink-3">{t("required.waivedBecause", { reason: r.waived_reason })}</p>}
          {r.current_document_id && (
            <Link href={`/documents/${r.current_document_id}`} className="self-start text-[13px] font-medium text-action hover:underline">
              {t("required.openDocument")}
            </Link>
          )}
          {canEdit && r.status !== "waived" && (
            <div className="grid gap-3 md:grid-cols-2">
              <UserPicker label={t("required.owner")} value={r.owner_user_id ?? ""} onChange={(v) => save({ owner_user_id: v || null })} />
              <DateInput label={t("required.dueDate")} value={dateOnly(r.due_at)} onChange={(d) => save({ due_at: toIso(d) })} />
              <div className="md:col-span-2">
                <NoteField value={r.note ?? ""} onSave={(note) => save({ note: note || null })} />
              </div>
            </div>
          )}
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {r.status === "waived" ? (
                <Button size="sm" variant="secondary" loading={unwaive.isPending} onClick={() => unwaive.mutate(r.document_type_code, { onSuccess: () => toast(t("required.unwaived", { name: r.name })), onError: fail })}>
                  {t("required.unwaive")}
                </Button>
              ) : waiving ? (
                <form
                  noValidate
                  className="flex w-full flex-col gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const p = validateWaive(r, reason);
                    if (p) return setReasonError(t(`requirements.problems.${p}`));
                    waive.mutate({ code: r.document_type_code, reason: reason.trim() }, { onSuccess: () => (setWaiving(false), toast(t("required.waived", { name: r.name }))), onError: fail });
                  }}
                >
                  <TextInput label={t("required.waiveReason")} value={reason} onChange={(v) => (setReason(v), setReasonError(null))} error={reasonError} autoFocus placeholder={t("required.waivePlaceholder")} />
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setWaiving(false)}>
                      {t("common.cancel")}
                    </Button>
                    <Button size="sm" variant="primary" type="submit" loading={waive.isPending}>
                      {t("required.waiveConfirm")}
                    </Button>
                  </div>
                </form>
              ) : (
                r.status !== "approved" && (
                  <Button size="sm" variant="ghost" onClick={() => setWaiving(true)}>
                    {t("required.waive")}
                  </Button>
                )
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

function NoteField({ value, onSave }: { value: string; onSave: (v: string) => void }) {
  const t = useDocT();
  const [v, setV] = useState(value);
  return <Textarea label={t("required.note")} value={v} onChange={setV} rows={2} onBlur={() => v !== value && onSave(v.trim())} maxLength={5000} />;
}

function AddRequirement({ shipmentId, existing, onDone }: { shipmentId: string; existing: RequiredDocument[]; onDone: () => void }) {
  const t = useDocT();
  const toast = useToast();
  const errorText = useErrorCopy();
  const types = useDocumentTypes();
  const add = useAddRequirement(shipmentId);
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<RequirementStage | "">("docs");
  const [provider, setProvider] = useState<Provider>("us");
  const [level, setLevel] = useState<RequirementLevel>("mandatory");
  const [due, setDue] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const typeOptions = useMemo<Option[]>(() => (types.data ?? []).map((x) => ({ value: x.code, label: x.name, hint: x.code, disabled: existing.some((e) => e.document_type_code === x.code) })), [types.data, existing]);
  return (
    <form
      noValidate
      className="flex flex-col gap-3 rounded-card border border-line bg-subtle p-3.5"
      onSubmit={(e) => {
        e.preventDefault();
        const body = { document_type_code: code, needed_by_stage: (stage || undefined) as RequirementStage, provider, level, due_at: toIso(due) };
        const p = validateCreate(body, existing);
        if (p) return setProblem(t(`requirements.problems.${p}`));
        add.mutate(body, { onSuccess: () => (toast(t("required.added")), onDone()), onError: (er) => setProblem(errorText(er)) });
      }}
    >
      <Select label={t("required.document")} value={code} onChange={(v) => (setCode(v), setProblem(null))} options={typeOptions} placeholder={t("required.documentPlaceholder")} />
      <div className="grid gap-3 md:grid-cols-2">
        <Select label={t("required.stage")} value={stage} onChange={(v) => setStage(v as RequirementStage)} options={STAGES.map((s) => ({ value: s, label: t(`required.stages.${s}`) }))} />
        <Select label={t("required.provider")} value={provider} onChange={(v) => setProvider(v as Provider)} options={PROVIDERS.map((s) => ({ value: s, label: t(`required.providers.${s}`) }))} />
        <Select label={t("required.level")} value={level} onChange={(v) => setLevel(v as RequirementLevel)} options={LEVELS.map((s) => ({ value: s, label: t(`required.levels.${s}`) }))} />
        <DateInput label={t("required.dueDate")} value={due} onChange={setDue} optional />
      </div>
      {problem && (
        <p role="alert" className="m-0 text-[12.5px] text-block-ink">
          {problem}
        </p>
      )}
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button size="sm" variant="primary" type="submit" loading={add.isPending}>
          {t("required.addConfirm")}
        </Button>
      </div>
    </form>
  );
}
