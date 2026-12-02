"use client";

// SHP-15 Milestone: add a milestone or a revised ETA with its time (entered in the place's own time zone) and a
// remark. Recording a code that already exists revises it: the earlier time is kept in its revisions. Actual times
// can't be in the future. A recorded fact can move a track by itself (a Sailed actual moves Operations to Sailed).
import { useEffect, useId, useMemo, useState } from "react";
import { Button, Callout, ConfirmDialog, DateTimeInput, Dialog, Select, TextInput, Textarea, useToast } from "@/components/ui";
import { useRecordMilestone, useRemoveMilestone, useUpdateMilestone, type Milestone, type MilestoneCode } from "@/lib/api/shipments";
import { milestoneChoices, portTimeZone, validateMilestone } from "@/lib/api/shipments/logic";
import { useShipLabels, useShipT } from "../i18n";
import type { ShipmentRecordCtx } from "../record/context";
import { DialogActions, DialogError, fieldErrorsOf, useResetOnOpen } from "./common";

const ARRIVAL_SIDE = new Set<MilestoneCode>(["ARRIVED", "DISCHARGED", "IMPORT_CLEARED", "DELIVERED", "TRANSHIPMENT"]);

export function MilestoneDialog({ ctx, open, onClose, code: initialCode, milestone, revision }: { ctx: ShipmentRecordCtx; open: boolean; onClose: () => void; code?: MilestoneCode; milestone?: Milestone; revision?: boolean }) {
  const t = useShipT();
  const L = useShipLabels();
  const toast = useToast();
  const formId = useId();
  const d = ctx.detail;
  const dg = d.cutoffs.some((c) => c.kind === "dg");
  const choices = useMemo(() => milestoneChoices(d.trade_direction, dg), [d.trade_direction, dg]);
  const [code, setCode] = useState<MilestoneCode>(milestone?.code ?? initialCode ?? (revision ? "ARRIVED" : choices[0]));
  const existing = milestone ?? d.milestones.find((m) => m.code === code);
  const [planned, setPlanned] = useState<string | null>(existing?.planned_at ?? null);
  const [actual, setActual] = useState<string | null>(existing?.actual_at ?? null);
  const [location, setLocation] = useState(existing?.location ?? "");
  const [note, setNote] = useState("");
  const [confirmRemove, setConfirmRemove] = useState(false);
  const record = useRecordMilestone(ctx.id);
  const update = useUpdateMilestone(ctx.id);
  const remove = useRemoveMilestone(ctx.id);
  const busy = record.isPending || update.isPending || remove.isPending;
  const error = record.error ?? update.error ?? remove.error;

  useResetOnOpen(open ? `${milestone?.id ?? ""}|${initialCode ?? ""}|${revision ? 1 : 0}` : null, () => {
    const c = milestone?.code ?? initialCode ?? (revision ? "ARRIVED" : choices[0]);
    const m = milestone ?? d.milestones.find((x) => x.code === c);
    setCode(c);
    setPlanned(m?.planned_at ?? null);
    setActual(m?.actual_at ?? null);
    setLocation(m?.location ?? "");
    setNote("");
  });
  useEffect(() => {
    if (open) {
      record.reset();
      update.reset();
      remove.reset();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- clear the last attempt's error when it opens
  }, [open]);

  const pickCode = (c: MilestoneCode) => {
    setCode(c);
    const m = d.milestones.find((x) => x.code === c);
    setPlanned(m?.planned_at ?? null);
    setActual(m?.actual_at ?? null);
    setLocation(m?.location ?? "");
  };

  const zone = portTimeZone(ARRIVAL_SIDE.has(code) ? d.pod : d.pol) ?? undefined;
  const issues = validateMilestone(existing ? { planned_at: planned, actual_at: actual } : { code, planned_at: planned ?? undefined, actual_at: actual ?? undefined });
  const server = fieldErrorsOf(error);
  const err = (f: "planned_at" | "actual_at") => server[f] ?? (issues.find((i) => i.field === f) ? t(f === "actual_at" ? "milestones.futureActual" : "milestones.needTime") : undefined);
  const nothing = !planned && !actual;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (issues.length || nothing) return;
    const done = () => {
      toast(t("milestones.saved", { milestone: L.milestone(code) }), { tone: "ok" });
      onClose();
    };
    if (existing) update.mutate({ milestoneId: existing.id, body: { planned_at: planned, actual_at: actual, location: location || null, remark: note || null, note: note || existing.note } }, { onSuccess: done });
    else record.mutate({ body: { code, planned_at: planned, actual_at: actual, location: location || null, note: note || null } }, { onSuccess: done });
  };

  return (
    <>
      <Dialog
        open={open}
        onClose={onClose}
        dismissible={!busy}
        size="md"
        title={milestone ? t("milestones.editTitle", { milestone: L.milestone(milestone.code, milestone.label) }) : revision ? t("milestones.revisedEta") : t("milestones.addTitle")}
        description={t("milestones.description", { ref: d.ref })}
        footer={
          <DialogActions
            form={formId}
            onCancel={onClose}
            busy={busy}
            disabled={nothing}
            primary={existing ? t("milestones.saveRevision") : t("milestones.record")}
            secondary={
              milestone ? (
                <Button variant="danger" onClick={() => setConfirmRemove(true)} disabled={busy} className="me-auto">
                  {t("milestones.remove")}
                </Button>
              ) : undefined
            }
          />
        }
      >
        <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 py-4" data-screen="SHP-15">
          {!milestone && <Select label={t("milestones.milestone")} value={code} onChange={(c) => pickCode(c as MilestoneCode)} options={choices.map((c) => ({ value: c, label: L.milestone(c), hint: d.milestones.some((m) => m.code === c && m.actual_at) ? t("milestones.done") : undefined }))} required />}
          {existing && !milestone && <Callout tone="info">{t("milestones.revises")}</Callout>}
          <div className="grid gap-3 sm:grid-cols-2">
            <DateTimeInput label={t("milestones.planned")} value={planned} onChange={setPlanned} timeZone={zone} error={err("planned_at")} />
            <DateTimeInput label={t("milestones.actual")} value={actual} onChange={setActual} timeZone={zone} error={err("actual_at")} hint={t("milestones.actualHint")} />
          </div>
          <TextInput label={t("milestones.location")} optional value={location} onChange={setLocation} maxLength={200} />
          <Textarea label={existing ? t("milestones.remark") : t("milestones.note")} optional value={note} onChange={setNote} rows={2} maxLength={500} hint={existing ? t("milestones.remarkHint") : undefined} />
          {zone && <p className="m-0 text-[12px] text-ink-4">{t("milestones.zoneNote", { zone })}</p>}
          <DialogError error={error} />
        </form>
      </Dialog>
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={t("milestones.removeTitle", { milestone: milestone ? L.milestone(milestone.code, milestone.label) : "" })}
        confirmLabel={t("milestones.remove")}
        tone="danger"
        busy={remove.isPending}
        onConfirm={() =>
          milestone &&
          remove.mutate(
            { milestoneId: milestone.id },
            {
              onSuccess: () => {
                toast(t("milestones.removed"), { tone: "ok" });
                setConfirmRemove(false);
                onClose();
              },
            },
          )
        }
      >
        {t("milestones.removeBody")}
      </ConfirmDialog>
    </>
  );
}
