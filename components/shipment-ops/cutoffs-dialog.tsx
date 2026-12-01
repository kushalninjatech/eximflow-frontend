// SHP-07 Cut-offs
"use client";

import { useState } from "react";
import { useNow } from "@/lib/use-now";
import { formatCountdown } from "@/lib/format";
import { cn } from "@/lib/cn";
import type { ShipmentFacts } from "@/lib/api/shipment-ops/facts";
import { CUTOFF_KINDS, cutoffColumn, useSetCutoff, type Booking, type CutoffKind } from "@/lib/api/bookings";
import { Button, Callout, DateTimeInput, Dialog, useToast } from "@/components/ui";
import { cutoffLabel, useOpsErrorText, useOpsT, useOpsWrite } from "./shared";

/** Set or clear the five cut-offs in the port's time. One PUT per changed row; unchanged rows aren't sent. */
export function CutoffsDialog({ facts, booking, dgOn, onClose }: { facts: ShipmentFacts; booking: Booking; dgOn: boolean; onClose: () => void }) {
  const t = useOpsT();
  const toast = useToast();
  const errorText = useOpsErrorText();
  const write = useOpsWrite(facts);
  const setCutoff = useSetCutoff(facts.id);
  const now = useNow(30_000);
  const air = facts.mode === "air";
  const kinds = CUTOFF_KINDS.filter((k) => k !== "dg" || dgOn || booking.dg_cutoff);
  const [values, setValues] = useState<Record<CutoffKind, string | null>>(() => Object.fromEntries(CUTOFF_KINDS.map((k) => [k, booking[cutoffColumn(k)] ?? null])) as Record<CutoffKind, string | null>);
  const [saving, setSaving] = useState(false);
  const changed = kinds.filter((k) => (values[k] ?? null) !== (booking[cutoffColumn(k)] ?? null));
  const etd = booking.etd ? new Date(booking.etd).getTime() : null;

  const save = async () => {
    if (!changed.length) return onClose();
    setSaving(true);
    let done = 0;
    try {
      for (const kind of changed) {
        const r = await write.run((ifMatch) => setCutoff.mutateAsync({ bookingId: booking.id, kind, at: values[kind], opts: { ifMatch } }));
        if (!r) return;
        done += 1;
      }
      toast(t("cutoffs.savedMany", { count: done }), { tone: "ok" });
      onClose();
    } catch (e) {
      toast(errorText(e), { tone: "block", description: done ? t("cutoffs.partly", { count: done }) : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={() => !saving && onClose()}
      size="lg"
      dismissible={!saving}
      title={t("cutoffs.dialogTitle")}
      description={t("cutoffs.dialogBody", { port: facts.pol.name || facts.pol.code, zone: facts.pol.timezone.replace(/_/g, " ") })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {t("actions.cancel")}
          </Button>
          <Button variant="primary" onClick={save} loading={saving} disabled={!changed.length}>
            {changed.length ? t("cutoffs.saveMany", { count: changed.length }) : t("cutoffs.noChanges")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col divide-y divide-hairline px-5">
        {kinds.map((k) => {
          const at = values[k];
          const cd = at ? formatCountdown(at, now) : null;
          const after = at && etd !== null && new Date(at).getTime() > etd;
          const dirty = changed.includes(k);
          return (
            <div key={k} className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_120px] sm:items-start" data-testid={`cutoff-edit-${k}`}>
              <div className="flex min-w-0 flex-col gap-1.5">
                <DateTimeInput label={cutoffLabel(t, k, air)} value={at} onChange={(x) => setValues((p) => ({ ...p, [k]: x }))} timeZone={facts.pol.timezone} />
                {after && <span className="text-[12.5px] text-warn-ink">{t("cutoff.afterEtd")}</span>}
              </div>
              <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end sm:pt-6">
                {cd ? (
                  <span className={cn("text-[12.5px] font-medium tabular-nums", cd.tone === "block" ? "text-block-ink" : cd.tone === "warn" ? "text-warn-ink" : "text-ink-3")}>{cd.missed ? t("cutoff.missed") : cd.text}</span>
                ) : (
                  <span className="text-[12.5px] text-ink-4">{t("cutoff.notSet")}</span>
                )}
                <div className="flex items-center gap-2">
                  {dirty && <span className="size-1.5 rounded-full bg-action" aria-label={t("cutoffs.changed")} />}
                  <Button size="sm" variant="ghost" disabled={!at} onClick={() => setValues((p) => ({ ...p, [k]: null }))}>
                    {t("cutoffs.clear")}
                  </Button>
                </div>
              </div>
            </div>
          );
        })}
        {booking.etd && changed.some((k) => values[k] && new Date(values[k]!).getTime() > new Date(booking.etd!).getTime()) && (
          <div className="py-4">
            <Callout tone="warn">{t("cutoffs.afterEtdNote")}</Callout>
          </div>
        )}
      </div>
      {write.dialog}
    </Dialog>
  );
}
