"use client";

// CLM-02 sections: status rail, amounts, deadlines, details, evidence, survey, root cause, settlement,
// recoveries, history.
import { useMemo, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, Callout, FileDrop, KeyValueList, MoneyText, Pill, Select, Timeline, formatBytes, useToast, type TimelineEvent } from "@/components/ui";
import { IconCheck, IconEdit, IconFile, IconImage, IconTrash } from "@/components/ui/icons";
import { DateText, StatusText } from "@/components/patterns";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { formatBaseEquivalent, formatDate, formatMoney } from "@/lib/format";
import type { ClaimDetail, ClaimStatus, EvidenceInput, EvidenceKind } from "@/lib/api/claims";
import { EVIDENCE_MAX_BYTES } from "@/lib/api/claims";
import { isInsuranceClaim, netOf, settlementApprovalRefusal, statusTone, type Deadline } from "@/lib/api/claims/logic";
import { useDeclarations, type InsurancePolicy } from "@/lib/api/risk";
import { creditIndemnity, marinePayout } from "@/lib/api/risk/logic";
import { CalcRow, SectionCard } from "../kit";

const MAIN: ClaimStatus[] = ["draft", "lodged", "surveying", "negotiating", "agreed", "settled"];
const dateLong = (d: string) => formatDate(d, { day: "numeric", month: "short", year: "numeric" });

/** The machine as a rail: done, current, next; off-ramps (rejected, withdrawn) shown when taken. */
export function StatusRail({ claim }: { claim: ClaimDetail }) {
  const t = useT("risk");
  const off = claim.status === "rejected" || claim.status === "withdrawn";
  const reached = new Set(claim.events.filter((e) => e.kind === "status" && e.to).map((e) => e.to as ClaimStatus));
  reached.add("draft");
  const idx = MAIN.indexOf(claim.status);
  const steps = off ? [...MAIN.filter((s) => s === "draft" || reached.has(s)), claim.status] : MAIN;
  return (
    // Focusable so keyboard people can scroll it on phones (axe scrollable-region-focusable).
    <nav aria-label={t("claims.railLabel")} tabIndex={0} className="-mx-1 overflow-x-auto rounded-control px-1 pb-1 outline-none [scrollbar-width:thin] focus-visible:ring-2 focus-visible:ring-action/40">
      <ol className="m-0 flex min-w-max list-none items-center gap-0 p-0">
        {steps.map((s, i) => {
          const current = s === claim.status;
          const done = !current && (off ? true : MAIN.indexOf(s) < idx);
          const tone = current ? statusTone(s) : "neutral";
          return (
            <li key={s} className="flex items-center" aria-current={current ? "step" : undefined}>
              {i > 0 && <span aria-hidden="true" className={cn("mx-1.5 h-px w-6 md:w-10", done || current ? "bg-ink-4" : "bg-line")} />}
              <span
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] whitespace-nowrap",
                  current
                    ? tone === "block"
                      ? "border-block-line bg-block-tint font-medium text-block-ink"
                      : tone === "ok"
                        ? "border-ok-line bg-ok-tint font-medium text-ok-ink"
                        : tone === "warn"
                          ? "border-warn-line bg-warn-tint font-medium text-warn-ink"
                          : "border-ink-4 bg-panel font-medium text-ink"
                    : done
                      ? "border-hairline bg-subtle text-ink-3"
                      : "border-dashed border-line bg-panel text-ink-4",
                )}
              >
                {done && <IconCheck size={12} aria-hidden="true" />}
                {t(`claims.status.${s}`)}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export function AmountsCard({ claim: c, policy }: { claim: ClaimDetail; policy: InsurancePolicy | null }) {
  const t = useT("risk");
  const decl = useDeclarations({ shipment_id: c.shipment_id ?? undefined, policy_id: c.policy_id ?? undefined }, { enabled: !!c.shipment_id && !!c.policy_id && !!policy?.marine });
  const net = netOf(c);
  const loss = c.survey?.assessed_loss ?? c.assessed ?? c.agreed ?? c.claimed;
  let expected: ReactNode = null;
  if (isInsuranceClaim(c) && policy) {
    if (policy.marine) {
      const d = decl.items.find((x) => x.status !== "cancelled");
      if (d && d.insured_value.currency === loss.currency) {
        const pay = marinePayout(loss, d.insured_value, policy.marine.deductible);
        expected = <CalcRow label={t("claims.amounts.expectedInsurer")} note={t("claims.amounts.marineNote", { insured: formatMoney(d.insured_value) })} value={<MoneyText amount={pay.amount} currency={pay.currency} />} />;
      }
    } else if (policy.credit) {
      const buyer = policy.credit.buyer_limits.find((b) => b.party_name === c.buyer_name);
      const r = creditIndemnity(loss, policy.credit, buyer?.party_id ?? "");
      expected = <CalcRow label={t("claims.amounts.expectedInsurer")} note={t("claims.amounts.creditNote", { pct: policy.credit.insured_pct })} value={<MoneyText amount={r.indemnity.amount} currency={r.indemnity.currency} />} />;
    }
  }
  const row = (label: string, m: { amount: string; currency: string } | null) => <CalcRow key={label} label={label} value={m ? <MoneyText amount={m.amount} currency={m.currency} /> : <span className="text-ink-4">—</span>} />;
  return (
    <SectionCard title={t("claims.amounts.title")}>
      <div className="flex flex-col">
        <CalcRow
          label={t("claims.fields.claimed")}
          note={c.claimed_base && c.fx_rate ? formatBaseEquivalent(c.claimed_base, c.fx_rate, c.updated_at.slice(0, 10)) : undefined}
          value={<MoneyText amount={c.claimed.amount} currency={c.claimed.currency} />}
        />
        {row(t("claims.fields.assessed"), c.survey?.assessed_loss ?? c.assessed)}
        {row(t("claims.fields.agreed"), c.agreed)}
        {row(t("claims.fields.settled"), c.settled)}
        {row(t("claims.fields.recovered"), Number(c.recovered.amount) ? c.recovered : null)}
        {expected}
        <CalcRow strong label={c.direction === "received" ? t("claims.amounts.netReceived") : t("claims.amounts.netFiled")} value={<MoneyText amount={net.amount} currency={net.currency} />} />
      </div>
    </SectionCard>
  );
}

export function DeadlinesCard({ deadlines }: { deadlines: Deadline[] }) {
  const t = useT("risk");
  return (
    <SectionCard title={t("claims.deadlinesTitle")}>
      {deadlines.length === 0 ? (
        <p className="m-0 text-[13px] text-ink-4">{t("claims.noDeadlines")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col divide-y divide-hairline p-0">
          {deadlines.map((d) => (
            <li key={d.code} className="flex items-center justify-between gap-3 py-2">
              <span className="flex min-w-0 flex-col">
                <span className="text-[13px] text-ink">{t(`claims.deadline.${d.code}`)}</span>
                <span className="text-[12px] text-ink-4">{dateLong(d.due)}</span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {d.hard && <Pill tone="block">{t("claims.fields.timeBar")}</Pill>}
                <span className={cn("tabular text-[12.5px] font-medium", d.tone === "block" ? "text-block-ink" : d.tone === "warn" ? "text-warn-ink" : "text-ink-3")}>
                  {d.days_left < 0 ? t("claims.daysPast", { count: -d.days_left }) : t("claims.daysLeft", { count: d.days_left })}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </SectionCard>
  );
}

function EditButton({ onClick, label }: { onClick?: () => void; label: string }) {
  if (!onClick) return null;
  return (
    <Button size="sm" variant="ghost" icon={<IconEdit size={13} />} onClick={onClick}>
      {label}
    </Button>
  );
}

export function DetailsPanel({ claim: c, onEdit }: { claim: ClaimDetail; onEdit?: () => void }) {
  const t = useT("risk");
  return (
    <SectionCard title={t("claims.details.title")} actions={<EditButton onClick={onEdit} label={t("claims.actions.edit")} />}>
      <KeyValueList
        items={[
          { key: "desc", label: t("claims.col.description"), value: c.description, wide: true },
          { key: "kind", label: t("claims.col.kind"), value: t(`claims.kind.${c.kind}`) },
          { key: "dir", label: t("claims.col.direction"), value: t(`claims.direction.${c.direction}`) },
          { key: "buyer", label: t("claims.col.buyer"), value: c.buyer_name },
          { key: "qty", label: t("claims.details.qtyAffected"), value: c.quantity_affected ? `${c.quantity_affected.value} ${c.quantity_affected.unit}` : null },
          { key: "incident", label: t("claims.col.incident"), value: c.incident_date ? dateLong(c.incident_date) : null },
          { key: "discovered", label: t("claims.col.discovered"), value: c.discovered_on ? dateLong(c.discovered_on) : null },
          { key: "notified", label: c.direction === "received" ? t("claims.col.notifiedUs") : t("claims.col.notified"), value: c.notified_on ? dateLong(c.notified_on) : null },
          ...(c.kind === "credit_insurance" ? [{ key: "due", label: t("claims.col.dueDate"), value: c.due_date ? dateLong(c.due_date) : null }] : []),
          { key: "so", label: t("claims.col.salesOrder"), value: c.sales_order_ref, mono: true },
          { key: "policy", label: t("claims.col.policy"), value: c.policy_no, mono: true },
        ].filter((i) => i.value !== null && i.value !== undefined && i.value !== "")}
      />
    </SectionCard>
  );
}

const EVIDENCE_KINDS: EvidenceKind[] = ["photo", "survey_report", "lab_report", "invoice", "packing_list", "bill_of_lading", "delivery_receipt", "correspondence", "credit_note", "other"];

function guessKind(name: string, type: string): EvidenceKind {
  const n = name.toLowerCase();
  if (type.startsWith("image/")) return "photo";
  if (n.includes("survey")) return "survey_report";
  if (n.includes("lab") || n.includes("coa") || n.includes("analysis")) return "lab_report";
  if (n.includes("invoice")) return "invoice";
  if (n.includes("packing")) return "packing_list";
  if (n.includes("bl") || n.includes("lading") || n.includes("awb")) return "bill_of_lading";
  if (n.includes("pod") || n.includes("delivery") || n.includes("receipt")) return "delivery_receipt";
  if (n.endsWith(".eml") || n.includes("email")) return "correspondence";
  return "other";
}

export function EvidencePanel({ claim: c, readOnly, onAdd, onRemove }: { claim: ClaimDetail; readOnly: boolean; onAdd: (input: EvidenceInput) => Promise<unknown>; onRemove: (id: string) => Promise<unknown> }) {
  const t = useT("risk");
  const toast = useToast();
  const errorText = useErrorText();
  const [kind, setKind] = useState<EvidenceKind | "auto">("auto");
  const [busy, setBusy] = useState(false);
  const upload = async (files: File[]) => {
    setBusy(true);
    for (const f of files) {
      try {
        await onAdd({ kind: kind === "auto" ? guessKind(f.name, f.type) : kind, file: f });
        toast(t("claims.evidence.added", { name: f.name }), { tone: "ok" });
      } catch (err) {
        toast(errorText(err), { tone: "block" });
      }
    }
    setBusy(false);
  };
  return (
    <SectionCard title={t("claims.tabs.evidence")} description={t("claims.evidence.help")}>
      <div className="flex flex-col gap-4">
        {!readOnly && (
          <div className="flex flex-col gap-3">
            <Select label={t("claims.evidence.kind")} value={kind} onChange={(k) => setKind(k as EvidenceKind | "auto")} options={[{ value: "auto", label: t("claims.evidence.auto") }, ...EVIDENCE_KINDS.map((k) => ({ value: k, label: t(`claims.evidenceKind.${k}`) }))]} className="max-w-xs" />
            <FileDrop
              onFiles={upload}
              accept=".pdf,image/*,.xlsx,.docx,.eml"
              maxSize={EVIDENCE_MAX_BYTES}
              disabled={busy}
              title={busy ? t("claims.evidence.uploading") : t("claims.evidence.drop")}
              hint={t("claims.evidence.limits")}
              onReject={(r) => toast(r[0]?.reason === "size" ? t("claims.evidence.tooLarge") : t("claims.evidence.badType"), { tone: "block" })}
            />
          </div>
        )}
        {c.evidence.length === 0 ? (
          <p className="m-0 text-[13px] text-ink-4">{t("claims.evidence.none")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col divide-y divide-hairline rounded-control border border-hairline p-0">
            {c.evidence.map((e) => (
              <li key={e.id} className="flex items-center gap-3 px-3 py-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3">{e.content_type.startsWith("image/") ? <IconImage size={15} /> : <IconFile size={15} />}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[13px] font-medium text-ink">{e.file_name}</span>
                  <span className="text-[12px] text-ink-4">
                    {t(`claims.evidenceKind.${e.kind}`)} · {formatBytes(e.size_bytes)} · {e.uploaded_by_name} · <DateText value={e.uploaded_at} mode="relative" />
                  </span>
                </span>
                {c.survey?.report_evidence_id === e.id && <Pill tone="ok">{t("claims.survey.reportPill")}</Pill>}
                {!readOnly && c.status === "draft" && (
                  <Button size="sm" variant="ghost" icon={<IconTrash size={13} />} aria-label={t("claims.evidence.remove", { name: e.file_name })} onClick={() => onRemove(e.id).catch((err) => toast(errorText(err), { tone: "block" }))}>
                    <span className="max-md:sr-only">{t("claims.evidence.removeShort")}</span>
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </SectionCard>
  );
}

export function SurveyPanel({ claim: c, onEdit }: { claim: ClaimDetail; onEdit?: () => void }) {
  const t = useT("risk");
  const s = c.survey;
  const report = s?.report_evidence_id ? c.evidence.find((e) => e.id === s.report_evidence_id) : null;
  return (
    <SectionCard title={t("claims.tabs.survey")} description={t("claims.survey.help")} actions={<EditButton onClick={onEdit} label={s ? t("claims.actions.edit") : t("claims.survey.add")} />}>
      {!s ? (
        <p className="m-0 text-[13px] text-ink-4">{t("claims.survey.none")}</p>
      ) : (
        <KeyValueList
          items={[
            { key: "surveyor", label: t("claims.survey.surveyor"), value: s.surveyor },
            { key: "location", label: t("claims.survey.location"), value: s.location },
            { key: "appointed", label: t("claims.survey.appointed"), value: s.appointed_on ? dateLong(s.appointed_on) : null },
            { key: "inspected", label: t("claims.survey.inspected"), value: s.inspected_on ? dateLong(s.inspected_on) : null },
            { key: "report", label: t("claims.survey.report"), value: report?.file_name },
            { key: "assessed", label: t("claims.fields.assessed"), value: s.assessed_loss ? <MoneyText amount={s.assessed_loss.amount} currency={s.assessed_loss.currency} /> : null },
            { key: "findings", label: t("claims.survey.findings"), value: s.findings, wide: true },
          ]}
        />
      )}
    </SectionCard>
  );
}

export function RootCausePanel({ claim: c, onEdit }: { claim: ClaimDetail; onEdit?: () => void }) {
  const t = useT("risk");
  return (
    <SectionCard title={t("claims.tabs.rootCause")} description={c.direction === "received" ? t("claims.rootCause.help") : undefined} actions={<EditButton onClick={onEdit} label={c.root_cause ? t("claims.actions.edit") : t("claims.rootCause.add")} />}>
      <KeyValueList
        items={[
          { key: "cause", label: t("claims.tabs.rootCause"), value: c.root_cause ? t(`claims.rootCause.${c.root_cause}`) : null },
          { key: "action", label: t("claims.rootCause.corrective"), value: c.corrective_action, wide: true },
        ]}
      />
    </SectionCard>
  );
}

export function SettlementPanel({ claim: c, canSettle, approver, onSettle, onApprove, onReject }: { claim: ClaimDetail; canSettle: boolean; approver: string; onSettle: () => void; onApprove: () => Promise<void>; onReject: () => void }) {
  const t = useT("risk");
  const [busy, setBusy] = useState(false);
  const s = c.settlement;
  if (!s)
    return (
      <SectionCard title={t("claims.tabs.settlement")}>
        <div className="flex flex-col items-start gap-3">
          <p className="m-0 text-[13px] text-ink-4">{c.status === "agreed" ? t("claims.settle.ready") : t("claims.settle.notYet")}</p>
          {c.status === "agreed" && canSettle && (
            <Button variant="primary" onClick={onSettle}>
              {t("claims.actions.settle")}
            </Button>
          )}
        </div>
      </SectionCard>
    );
  const refusal = s.approval.status === "pending" ? settlementApprovalRefusal(c, approver, "approve") : null;
  return (
    <SectionCard title={t("claims.tabs.settlement")} tone={s.approval.status === "pending" ? "warn" : undefined}>
      <div className="flex flex-col gap-4">
        <KeyValueList
          items={[
            { key: "method", label: t("claims.settle.method"), value: t(`claims.method.${s.method}`) },
            { key: "amount", label: t("claims.settle.amount"), value: <MoneyText amount={s.amount.amount} currency={s.amount.currency} /> },
            { key: "date", label: t("claims.settle.date"), value: dateLong(s.settled_on) },
            { key: "ref", label: t("claims.settle.reference"), value: s.credit_note_ref ?? s.reference, mono: true },
            { key: "by", label: t("claims.settle.proposedBy"), value: `${s.proposed_by_name} · ${dateLong(s.proposed_at)}` },
            { key: "approval", label: t("claims.settle.approval"), value: <StatusText tone={s.approval.status === "pending" ? "warn" : s.approval.status === "rejected" ? "block" : "ok"}>{t(`claims.approval.${s.approval.status}`)}</StatusText> },
            ...(s.approval.by_name ? [{ key: "decided", label: t("claims.settle.decidedBy"), value: `${s.approval.by_name}${s.approval.at ? ` · ${dateLong(s.approval.at)}` : ""}` }] : []),
            ...(s.approval.reason ? [{ key: "reason", label: t("claims.reason.label"), value: s.approval.reason, wide: true }] : []),
            ...(s.note ? [{ key: "note", label: t("claims.settle.note"), value: s.note, wide: true }] : []),
          ]}
        />
        {s.approval.status === "pending" && (
          <Callout tone="warn" title={t("claims.approval.pending")}>
            <p className="m-0">{t("claims.approval.waitingBody", { name: s.proposed_by_name })}</p>
            {canSettle ? (
              refusal === "same_person" ? (
                <p className="m-0 mt-2 font-medium">{t("claims.issues.approval.same_person")}</p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    loading={busy}
                    onClick={async () => {
                      setBusy(true);
                      await onApprove();
                      setBusy(false);
                    }}
                  >
                    {t("claims.actions.approvePayout")}
                  </Button>
                  <Button variant="danger" onClick={onReject} disabled={busy}>
                    {t("claims.actions.rejectPayout")}
                  </Button>
                </div>
              )
            ) : (
              <p className="m-0 mt-2">{t("claims.approval.noPermission")}</p>
            )}
          </Callout>
        )}
      </div>
    </SectionCard>
  );
}

export function RecoveriesPanel({ claim: c, onAdd }: { claim: ClaimDetail; onAdd?: () => void }) {
  const t = useT("risk");
  return (
    <SectionCard
      title={t("claims.tabs.recoveries")}
      description={t("claims.recovery.help")}
      actions={
        onAdd ? (
          <Button size="sm" onClick={onAdd}>
            {t("claims.actions.addRecovery")}
          </Button>
        ) : undefined
      }
    >
      {c.recoveries.length === 0 ? (
        <p className="m-0 text-[13px] text-ink-4">{t("claims.recovery.none")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-[13px]">
            <thead>
              <tr className="border-b border-hairline text-start text-[12px] text-ink-4">
                <th className="py-2 pe-3 text-start font-medium">{t("claims.recovery.source")}</th>
                <th className="py-2 pe-3 text-start font-medium">{t("claims.recovery.from")}</th>
                <th className="py-2 pe-3 text-start font-medium">{t("claims.recovery.date")}</th>
                <th className="py-2 pe-3 text-start font-medium">{t("claims.settle.reference")}</th>
                <th className="py-2 text-end font-medium">{t("claims.recovery.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {c.recoveries.map((r) => (
                <tr key={r.id} className="border-b border-hairline last:border-0">
                  <td className="py-2 pe-3">{t(`claims.recoverySource.${r.source}`)}</td>
                  <td className="py-2 pe-3">{r.from_name}</td>
                  <td className="py-2 pe-3">{dateLong(r.received_on)}</td>
                  <td className="mono py-2 pe-3 text-[12.5px]">{r.reference ?? "—"}</td>
                  <td className="py-2 text-end">
                    <MoneyText amount={r.amount.amount} currency={r.amount.currency} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </SectionCard>
  );
}

export function HistoryPanel({ claim: c }: { claim: ClaimDetail }) {
  const t = useT("risk");
  const events = useMemo<TimelineEvent[]>(
    () =>
      c.events.map((e, i) => ({
        id: `${e.at}-${i}`,
        at: e.at,
        actor: e.by_name ?? t("screening.system"),
        tone: e.kind === "status" && e.to ? statusTone(e.to) : "neutral",
        title: e.kind === "status" && e.to ? t("claims.history.moved", { from: e.from ? t(`claims.status.${e.from}`) : "—", to: t(`claims.status.${e.to}`) }) : t(`claims.history.${e.kind}`),
        body: e.text ?? undefined,
      })),
    [c.events, t],
  );
  return (
    <SectionCard title={t("claims.tabs.history")}>
      {events.length ? <Timeline events={events} /> : <p className="m-0 text-[13px] text-ink-4">{t("claims.history.none")}</p>}
    </SectionCard>
  );
}
