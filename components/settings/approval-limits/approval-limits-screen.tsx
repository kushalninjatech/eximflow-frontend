"use client";

// SET-08 Approval limits: per-role limits, margin floor, payments the owner approves, and a live "who can approve this?" check.
import { useMemo, useState } from "react";
import { canApproveAlone, LIMITABLE_ROLES, validateLimits, type ApprovalLimits, type ApprovalLimitsUpdate } from "@/lib/api/approval-limits";
import { useApprovalLimits, useSetApprovalLimits } from "@/lib/api/approval-limits/hooks";
import { useMembers } from "@/lib/api/members/hooks";
import { useWorkspace } from "@/lib/api/workspace/hooks";
import { isConflictError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, Callout, CurrencyPicker, NumberInput, PercentInput, Select } from "@/components/ui";
import { formatRelative } from "@/lib/format";
import { Panel, PanelHead, QueryGate, ReadOnlyNote, SettingsPage, useHas, useRun, useSettingsT, StatusLabel } from "../kit";
import { useRoleText } from "../users/users-screen";
import type { Role } from "@/lib/api/roles/logic";

type Draft = { role_limits: { role: Role; amount: string; currency: string }[]; margin_floor_pct: string; threshold_amount: string; threshold_currency: string };

function toDraft(l: ApprovalLimits, base: string): Draft {
  return {
    role_limits: LIMITABLE_ROLES.map((r) => {
      const x = l.role_limits.find((y) => y.role === r);
      return { role: r, amount: x?.amount ?? "", currency: x?.currency ?? base };
    }),
    margin_floor_pct: l.margin_floor_pct ?? "",
    threshold_amount: l.payment_threshold?.amount ?? "",
    threshold_currency: l.payment_threshold?.currency ?? base,
  };
}

function toBody(d: Draft): ApprovalLimitsUpdate {
  return {
    role_limits: d.role_limits.filter((r) => r.amount.trim()).map((r) => ({ role: r.role, amount: r.amount.trim(), currency: r.currency })),
    margin_floor_pct: d.margin_floor_pct.trim() || null,
    payment_threshold: d.threshold_amount.trim() ? { amount: d.threshold_amount.trim(), currency: d.threshold_currency } : null,
  };
}

export function ApprovalLimitsScreen() {
  const { t } = useSettingsT();
  const q = useApprovalLimits();
  return (
    <SettingsPage screen="SET-08" title={t("sections.approval-limits.label")} description={t("limits.intro")}>
      <QueryGate query={q} fields={8}>
        {() => <LimitsForm limits={q.data!} />}
      </QueryGate>
    </SettingsPage>
  );
}

function LimitsForm({ limits }: { limits: ApprovalLimits }) {
  const { t } = useSettingsT();
  const role = useRoleText();
  const has = useHas();
  const canEdit = has(["settings:manage", "finance:write"]);
  const ws = useWorkspace();
  const base = ws.data?.base_currency ?? "USD";
  const save = useSetApprovalLimits();
  const run = useRun();
  const errorText = useErrorText();
  const [draft, setDraft] = useState<Draft>(() => toDraft(limits, base));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const pristine = useMemo(() => JSON.stringify(toBody(toDraft(limits, base))) === JSON.stringify(toBody(draft)), [limits, base, draft]);
  // Someone else saved (live update): follow the server when nothing is being edited here.
  const [seenVersion, setSeenVersion] = useState(limits.version);
  if (seenVersion !== limits.version) {
    setSeenVersion(limits.version);
    if (pristine) setDraft(toDraft(limits, base));
  }

  const setRow = (i: number, patch: Partial<Draft["role_limits"][number]>) => setDraft((d) => ({ ...d, role_limits: d.role_limits.map((r, j) => (j === i ? { ...r, ...patch } : r)) }));
  const submit = async () => {
    const body = toBody(draft);
    const e = validateLimits(body);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      await save.mutateAsync({ current: limits, next: body });
      setConflict(false);
      await run(async () => undefined, { success: t("limits.saved") });
    } catch (err) {
      if (isConflictError(err)) setConflict(true);
      else setErrors({ _: errorText(err) });
    }
  };
  const rowError = (role: Role, f: "amount" | "currency") => {
    const i = toBody(draft).role_limits?.findIndex((r) => r.role === role) ?? -1;
    return i >= 0 ? errors[`role_limits.${i}.${f}`] : undefined;
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      {!canEdit && <ReadOnlyNote>{t("limits.readOnly")}</ReadOnlyNote>}
      {conflict && (
        <Callout
          tone="warn"
          title={t("limits.conflictTitle")}
          action={
            <Button size="sm" variant="secondary" onClick={() => (setDraft(toDraft(limits, base)), setConflict(false))}>
              {t("limits.loadLatest")}
            </Button>
          }
        >
          {t("limits.conflictBody")}
        </Callout>
      )}
      <Panel as="section" aria-labelledby="role-limits-h" className="overflow-hidden">
        <PanelHead title={<span id="role-limits-h">{t("limits.byRole")}</span>} meta={t("limits.byRoleMeta")} />
        <div className="divide-y divide-hairline">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[180px_minmax(0,1fr)]">
            <span className="text-[13.5px] font-medium text-ink">{role.name("owner")}</span>
            <span className="text-[13px] text-ink-3">{t("limits.ownerNoLimit")}</span>
          </div>
          {draft.role_limits.map((r, i) => (
            <div key={r.role} className="grid items-start gap-3 px-4 py-3 sm:grid-cols-[180px_minmax(0,320px)_220px]">
              <div className="pt-2">
                <div className="text-[13.5px] font-medium text-ink">{role.name(r.role)}</div>
              </div>
              <NumberInput label={t("limits.limitFor", { role: role.name(r.role) })} labelHidden value={r.amount} onChange={(v) => setRow(i, { amount: v })} min="0" placeholder={t("limits.noneSet")} disabled={!canEdit} error={rowError(r.role, "amount")} />
              <CurrencyPicker label={t("limits.currencyFor", { role: role.name(r.role) })} labelHidden value={r.currency} onChange={(v) => setRow(i, { currency: v })} disabled={!canEdit} error={rowError(r.role, "currency")} />
            </div>
          ))}
        </div>
      </Panel>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel as="section" aria-labelledby="margin-h" className="p-4">
          <h2 id="margin-h" className="m-0 text-[14px] font-semibold text-ink">
            {t("limits.marginTitle")}
          </h2>
          <p className="m-0 mb-3 mt-1 text-[12.5px] leading-[18px] text-ink-4">{t("limits.marginBody")}</p>
          <PercentInput label={t("limits.marginFloor")} value={draft.margin_floor_pct} onChange={(v) => setDraft((d) => ({ ...d, margin_floor_pct: v }))} disabled={!canEdit} error={errors.margin_floor_pct} placeholder={t("limits.noFloor")} />
        </Panel>
        <Panel as="section" aria-labelledby="threshold-h" className="p-4">
          <h2 id="threshold-h" className="m-0 text-[14px] font-semibold text-ink">
            {t("limits.thresholdTitle")}
          </h2>
          <p className="m-0 mb-3 mt-1 text-[12.5px] leading-[18px] text-ink-4">{t("limits.thresholdBody")}</p>
          <div className="grid grid-cols-[minmax(0,1fr)_200px] gap-3">
            <NumberInput label={t("limits.thresholdAmount")} value={draft.threshold_amount} onChange={(v) => setDraft((d) => ({ ...d, threshold_amount: v }))} min="0" disabled={!canEdit} error={errors["payment_threshold.amount"]} placeholder={t("limits.noThreshold")} />
            <CurrencyPicker label={t("limits.thresholdCurrency")} value={draft.threshold_currency} onChange={(v) => setDraft((d) => ({ ...d, threshold_currency: v }))} disabled={!canEdit} />
          </div>
        </Panel>
      </div>

      <TryIt limits={{ ...limits, ...toBody(draft), role_limits: toBody(draft).role_limits ?? [] } as unknown as ApprovalLimits} base={base} />

      {errors._ && (
        <p role="alert" className="m-0 text-[12.5px] text-block-ink">
          {errors._}
        </p>
      )}
      {canEdit && (
        <div className="sticky bottom-0 z-10 -mx-1 flex items-center justify-end gap-3 border-t border-line-soft bg-canvas/95 px-1 py-3 backdrop-blur max-shell:bottom-[calc(56px+env(safe-area-inset-bottom))]">
          {limits.updated_at && <span className="me-auto text-[12px] text-ink-3">{t("limits.updated", { when: formatRelative(limits.updated_at) })}</span>}
          {!pristine && (
            <Button variant="secondary" onClick={() => (setDraft(toDraft(limits, base)), setErrors({}))}>
              {t("common.discard")}
            </Button>
          )}
          <Button type="submit" variant="primary" disabled={pristine} loading={save.isPending}>
            {t("limits.save")}
          </Button>
        </div>
      )}
    </form>
  );
}

/** "Can Priya approve a USD 40,000 order alone?" — runs the same rule the server applies. */
function TryIt({ limits, base }: { limits: ApprovalLimits; base: string }) {
  const { t } = useSettingsT();
  const members = useMembers();
  const active = (members.data ?? []).filter((m) => m.status === "active");
  const [who, setWho] = useState("");
  const [amount, setAmount] = useState("40000");
  const [kind, setKind] = useState<"commitment" | "payment">("commitment");
  const member = active.find((m) => m.membership_id === who) ?? active.find((m) => m.role !== "owner");
  const currency = limits.role_limits[0]?.currency ?? base;
  const verdict = member && amount ? canApproveAlone(member, { amount, currency }, limits, kind) : null;
  const reason = verdict && !verdict.ok ? t(`limits.try.${verdict.reason}` as "limits.try.over_limit") : null;
  return (
    <Panel as="section" aria-labelledby="try-h" className="p-4">
      <h2 id="try-h" className="m-0 text-[14px] font-semibold text-ink">
        {t("limits.try.title")}
      </h2>
      <p className="m-0 mb-3 mt-1 text-[12.5px] text-ink-4">{t("limits.try.body")}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Select label={t("limits.try.who")} value={member?.membership_id ?? ""} onChange={setWho} options={active.map((m) => ({ value: m.membership_id, label: m.full_name }))} />
        <NumberInput label={t("limits.try.amount", { currency })} value={amount} onChange={setAmount} min="0" />
        <Select label={t("limits.try.kind")} value={kind} onChange={(v) => setKind(v as typeof kind)} options={[{ value: "commitment", label: t("limits.try.commitment") }, { value: "payment", label: t("limits.try.payment") }]} />
      </div>
      {verdict && member && (
        <div aria-live="polite" className="mt-3">
          <StatusLabel tone={verdict.ok ? "ok" : "warn"}>{verdict.ok ? t("limits.try.yes", { name: member.full_name }) : t("limits.try.no", { name: member.full_name, reason: reason ?? "" })}</StatusLabel>
        </div>
      )}
    </Panel>
  );
}
