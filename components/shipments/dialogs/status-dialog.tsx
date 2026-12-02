"use client";

// SHP-16 Change status: pick a track, see where it stands and where it can go. Allowed targets are selectable;
// blocked ones list what's missing, each linked to its fix. Backward moves, hold, cancel and "not applicable" need
// a reason; closing lists the open obligations. The move is optimistic; a refusal (409) puts the server's reasons
// back on screen.
import { useEffect, useId, useMemo, useState } from "react";
import { cn } from "@/lib/cn";
import { Dialog, Segmented, Textarea, useToast } from "@/components/ui";
import { isApiError } from "@/lib/api/core/errors";
import { useTransitionShipment, type MilestoneCode, type ParallelTrack, type Track, type TransitionOption } from "@/lib/api/shipments";
import { requirementLabel, sortedMoves } from "@/lib/api/shipments/logic";
import { useShipLabels, useShipT } from "../i18n";
import { RequirementChips } from "../parts/requirement-chips";
import type { ShipmentRecordCtx } from "../record/context";
import { DialogActions, DialogError, useResetOnOpen } from "./common";

const TRACKS: Track[] = ["ops", "documents", "money", "regulatory", "shipment"];

export function StatusDialog({ ctx, open, onClose, initialTrack, initialTo, onMilestone }: { ctx: ShipmentRecordCtx; open: boolean; onClose: () => void; initialTrack?: Track; initialTo?: string; onMilestone: (code: MilestoneCode) => void }) {
  const t = useShipT();
  const L = useShipLabels();
  const toast = useToast();
  const form = useId();
  const d = ctx.detail;
  const [track, setTrack] = useState<Track>(initialTrack ?? "ops");
  const [to, setTo] = useState<string | null>(initialTo ?? null);
  const [reason, setReason] = useState("");
  const [touched, setTouched] = useState(false);
  const move = useTransitionShipment(ctx.id);
  const { reset } = move;

  useResetOnOpen(open ? `${initialTrack ?? ""}|${initialTo ?? ""}` : null, () => {
    setTrack(initialTrack ?? "ops");
    setTo(initialTo ?? null);
    setReason("");
    setTouched(false);
  });
  useEffect(() => {
    if (open) {
      reset();
    }
  }, [open, reset]);

  const options = useMemo(() => sortedMoves(d.transitions.filter((o) => o.track === track)), [d.transitions, track]);
  const chosen = options.find((o) => o.to === to) ?? null;
  // Earlier steps the facts don't allow are rarely what someone wants: tucked behind "Show earlier steps".
  const [showBack, setShowBack] = useState(false);
  const hiddenBack = options.filter((o) => o.backward && !o.allowed);
  const visible = showBack ? options : options.filter((o) => !(o.backward && !o.allowed) || o.to === to);
  const current = track === "shipment" ? d.status : d.tracks[track as ParallelTrack].state;
  const currentLabel = track === "shipment" ? L.state("shipment", d.status) : L.state(track, current, d.tracks[track as ParallelTrack].label);
  const needsReason = !!chosen?.needs_reason;
  const reasonMissing = needsReason && reason.trim().length < 3;

  // A refused move: the server's reasons win over the cached options.
  const refused = isApiError(move.error) && move.error.status === 409 ? ((move.error.problem.details?.missing as string[] | undefined) ?? []) : [];

  const verb = (o: TransitionOption): string => {
    if (o.track === "shipment") {
      if (o.to === "on_hold") return t("record.actions.hold");
      if (o.to === "open") return t("record.actions.resume");
      if (o.to === "closed") return t("record.actions.close");
      if (o.to === "cancelled") return t("record.actions.cancel");
    }
    return t("dialogs.status.moveTo", { track: L.track(o.track), state: L.state(o.track, o.to, o.label) });
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!chosen || !chosen.allowed || reasonMissing) return;
    move.mutate(
      { track, to: chosen.to, reason: needsReason ? reason.trim() : null },
      {
        onSuccess: () => {
          toast(t("header.moved", { track: L.track(track), state: L.state(track, chosen.to, chosen.label) }), { tone: "ok" });
          onClose();
        },
      },
    );
  };

  const counts = useMemo(() => Object.fromEntries(TRACKS.map((tr) => [tr, d.transitions.filter((o) => o.track === tr && o.allowed).length])), [d.transitions]);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      dismissible={!move.isPending}
      size="md"
      title={t("dialogs.status.title")}
      description={t("dialogs.status.description", { ref: d.ref })}
      footer={<DialogActions form={form} onCancel={onClose} busy={move.isPending} disabled={!chosen || !chosen.allowed} primary={chosen ? verb(chosen) : t("dialogs.status.pick")} tone={chosen?.to === "cancelled" ? "dangerSolid" : "primary"} />}
    >
      <form id={form} onSubmit={submit} noValidate className="flex flex-col gap-4 px-5 py-4" data-screen="SHP-16">
        <div className="-mx-1 overflow-x-auto px-1 [scrollbar-width:none]">
          <Segmented
            label={t("dialogs.status.track")}
            value={track}
            onChange={(k) => {
              setTrack(k);
              setTo(null);
              setShowBack(false);
              move.reset();
            }}
            items={TRACKS.map((k) => ({ key: k, label: L.track(k), count: counts[k] || undefined }))}
          />
        </div>

        <div className="flex items-baseline justify-between gap-3 rounded-control bg-subtle px-3 py-2 text-[13px]">
          <span className="text-ink-4">{t("dialogs.status.now")}</span>
          <span className="font-semibold text-ink">{currentLabel}</span>
        </div>

        {options.length === 0 ? (
          <p className="m-0 text-[13px] text-ink-4">{t("dialogs.status.noMoves")}</p>
        ) : (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-2 text-[12.5px] font-medium text-ink-3">{t("dialogs.status.moveTo_legend")}</legend>
            {visible.map((o) => {
              const on = o.to === to;
              const id = `${form}-${o.to}`;
              return (
                <div key={o.to} className={cn("rounded-card border transition-colors", on ? "border-ink bg-panel shadow-raise" : "border-line bg-panel hover:border-ink-6", !o.allowed && "bg-subtle/60")}>
                  <label htmlFor={id} className={cn("flex items-start gap-3 px-3 py-2.5 max-md:min-h-11", o.allowed ? "cursor-pointer" : "cursor-not-allowed")}>
                    <input id={id} type="radio" name={`${form}-to`} value={o.to} checked={on} disabled={!o.allowed} onChange={() => setTo(o.to)} className="mt-1 size-4 shrink-0 accent-[var(--color-ink)]" />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-medium text-ink">
                        {L.state(o.track, o.to, o.label)}
                        {o.backward && <span className="rounded-full bg-subtle px-1.5 text-[11px] font-medium text-ink-4">{t("dialogs.status.backward")}</span>}
                        {o.needs_reason && o.allowed && <span className="text-[11.5px] font-normal text-ink-4">{t("dialogs.status.needsReason")}</span>}
                      </span>
                      {!o.allowed && o.missing.length > 0 && <span className="text-[12.5px] text-ink-4">{o.to === "closed" ? t("dialogs.status.obligations") : t("dialogs.status.blocked")}</span>}
                    </span>
                  </label>
                  {!o.allowed && o.missing.length > 0 && (
                    <div className="px-3 pb-3 ps-10">
                      <RequirementChips
                        missing={o.missing}
                        labels={o.missing_labels}
                        actions={{
                          shipmentKey: ctx.routeKey,
                          onMilestone: (code) => {
                            onClose();
                            onMilestone(code);
                          },
                          onTrack: (tr) => {
                            setTrack(tr);
                            setTo(null);
                          },
                        }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
            {hiddenBack.length > 0 && (
              <button type="button" onClick={() => setShowBack((v) => !v)} aria-expanded={showBack} className="self-start rounded-control px-1 py-1 text-[12.5px] font-medium text-ink-3 hover:text-ink max-md:min-h-11">
                {showBack ? t("dialogs.status.hideBack") : t("dialogs.status.showBack", { count: hiddenBack.length })}
              </button>
            )}
          </fieldset>
        )}

        {needsReason && (
          <Textarea
            label={chosen?.to === "on_hold" ? t("dialogs.status.holdReason") : chosen?.to === "cancelled" ? t("dialogs.status.cancelReason") : t("dialogs.status.reason")}
            value={reason}
            onChange={setReason}
            required
            rows={3}
            maxLength={500}
            hint={t("dialogs.status.reasonHint")}
            error={touched && reasonMissing ? t("dialogs.status.reasonRequired") : undefined}
          />
        )}

        <DialogError error={move.error} onReload={() => move.reset()}>
          {refused.length > 0 && (
            <RequirementChips
              className="mt-2"
              missing={refused}
              labels={refused.map((c) => requirementLabel(c))}
              actions={{ shipmentKey: ctx.routeKey, onMilestone: (code) => (onClose(), onMilestone(code)), onTrack: (tr) => (setTrack(tr), setTo(null), move.reset()) }}
            />
          )}
        </DialogError>
      </form>
    </Dialog>
  );
}
