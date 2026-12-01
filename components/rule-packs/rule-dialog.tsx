"use client";

import { useState } from "react";
import type { IfMissing, RuleInput } from "@/lib/api/rule-packs/legacy";
import { FIELDS, parseCondition } from "@/lib/api/rule-packs/legacy/conditions";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";

export const fieldClass = "h-9 w-full rounded-control border border-control bg-white px-2.5 text-[13.5px] text-ink outline-none focus:border-action max-shell:h-11";

const ANCHORS = ["BL draft", "BL date", "Booking request", "Stuffing date", "Shipment date", "Vessel DG cut-off", "Vessel loading", "Gate-in", "Docs to bank", "Arrival"];

export const EMPTY_RULE: RuleInput = { condition: "always", document: "", issuer: "You", lead_days: 0, anchor: "BL draft", if_missing: "blocks" };

/**
 * Add or edit one rule. The condition is checked live with the same parser the rule
 * engine uses, so what you save is what the preview evaluates.
 */
export function RuleDialog({
  title,
  initial,
  primaryLabel,
  pending,
  onSave,
  onDelete,
  onClose,
}: {
  title: string;
  initial: RuleInput;
  primaryLabel: string;
  pending?: boolean;
  onSave: (r: RuleInput) => void;
  onDelete?: () => void;
  onClose: () => void;
}) {
  const [r, setR] = useState<RuleInput>(initial);
  const [lead, setLead] = useState(String(initial.lead_days));
  const parsed = parseCondition(r.condition);
  const leadOk = /^\d{1,3}$/.test(lead.trim());
  const docOk = r.document.trim().length > 0;
  const ok = parsed.ok && leadOk && docOk && r.anchor.trim().length > 0;
  const set = (patch: Partial<RuleInput>) => setR((x) => ({ ...x, ...patch }));

  return (
    <Dialog open onClose={onClose} title={title} className="w-[min(600px,calc(100vw-24px))]">
      <form
        noValidate
        className="flex flex-col gap-3.5 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ok) onSave({ ...r, condition: r.condition.trim(), document: r.document.trim(), issuer: r.issuer.trim() || "You", anchor: r.anchor.trim(), lead_days: Number(lead) });
        }}
      >
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Condition
          <input
            className={cn(fieldClass, "mono text-[13px]", !parsed.ok && "border-block-line")}
            value={r.condition}
            onChange={(e) => set({ condition: e.target.value })}
            aria-invalid={!parsed.ok}
            aria-describedby="cond-help"
            spellCheck={false}
          />
        </label>
        <p id="cond-help" className={cn("-mt-2 m-0 text-[12px]", parsed.ok ? "text-ink-4" : "text-block-ink")} role={parsed.ok ? undefined : "alert"}>
          {parsed.ok
            ? `“always”, or fields joined with “and”: ${FIELDS.join(", ")}. E.g. UN class in (3, 8) and destination in EU.`
            : parsed.error}
        </p>
        <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
          Required document
          <input className={fieldClass} value={r.document} onChange={(e) => set({ document: e.target.value })} aria-invalid={!docOk} placeholder="e.g. Phytosanitary certificate" />
        </label>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[1.4fr_.6fr_1.4fr]">
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            Issuer
            <input className={fieldClass} value={r.issuer} onChange={(e) => set({ issuer: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            Lead days
            <input className={cn(fieldClass, "mono")} inputMode="numeric" value={lead} onChange={(e) => setLead(e.target.value)} aria-invalid={!leadOk} />
          </label>
          <label className="flex flex-col gap-1.5 text-[12px] text-ink-4">
            Deadline anchor
            <input className={fieldClass} list="rule-anchors" value={r.anchor} onChange={(e) => set({ anchor: e.target.value })} />
            <datalist id="rule-anchors">{ANCHORS.map((a) => <option key={a} value={a} />)}</datalist>
          </label>
        </div>
        <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
          <legend className="mb-1.5 p-0 text-[12px] text-ink-4">If missing</legend>
          <div className="flex gap-0.5 rounded-control bg-canvas p-[3px]">
            {(["blocks", "warns"] as IfMissing[]).map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={r.if_missing === k}
                onClick={() => set({ if_missing: k })}
                className={cn("h-7 flex-1 rounded-md text-[12.5px] max-shell:h-9", r.if_missing === k ? "bg-white font-semibold text-ink shadow-tab" : "text-ink-3 hover:text-ink")}
              >
                {k === "blocks" ? "Blocks the shipment" : "Warns only"}
              </button>
            ))}
          </div>
        </fieldset>
        {!leadOk && <p role="alert" className="m-0 text-[12.5px] text-block-ink">Lead days must be a whole number, 0 or more.</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {onDelete ? <Button variant="danger" onClick={onDelete} disabled={pending}>Delete rule</Button> : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={!ok || pending}>{pending ? "Saving…" : primaryLabel}</Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
