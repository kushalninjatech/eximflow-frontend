"use client";

import { useId, useState } from "react";
import { usePreviewSamples, useRulePreview, type PreviewOverrides, type RulePack } from "@/lib/api/rule-packs/legacy";
import { cn } from "@/lib/cn";
import { Select } from "@/components/ui/combobox";
import { Dialog } from "@/components/ui/overlay";
import { ErrorState, Skeleton } from "@/components/ui/primitives";

const PAYMENTS = ["CAD", "DA 30", "DA 60", "LC 60", "Advance"].map((x) => ({ value: x, label: x }));
const CONTAINERS = ["FCL", "LCL", "ISO tank", "Reefer"].map((x) => ({ value: x, label: x }));
/** Same height as the dialog's other fields (`fieldClass`): 36px on desktop, 44px below the shell breakpoint. */
const FIELD = "shell:h-9 max-shell:h-11 disabled:cursor-not-allowed disabled:bg-subtle disabled:text-ink-4";

/** "Test on a shipment": which documents a sample shipment would need under this pack. Deterministic, no AI. */
export function TestDialog({ pack, onClose }: { pack: RulePack; onClose: () => void }) {
  const uid = useId();
  const samples = usePreviewSamples(true);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [overrides, setOverrides] = useState<PreviewOverrides>({});
  const ref = picked ?? samples.data?.default_for[pack.id] ?? samples.data?.items[0]?.ref;
  const preview = useRulePreview(pack.id, ref, overrides);
  const sample = samples.data?.items.find((s) => s.ref === ref);
  const p = preview.data;

  return (
    <Dialog open onClose={onClose} title={`Test ${pack.name} on a shipment`} className="w-[min(720px,calc(100vw-24px))]">
      <div className="flex flex-col gap-4 px-5 py-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
          <fieldset disabled={!samples.data} className="m-0 flex min-w-0 flex-col gap-1.5 border-0 p-0">
            <label htmlFor={`${uid}-sample`} className="text-[12px] text-ink-4">
              Sample shipment
            </label>
            <Select
              id={`${uid}-sample`}
              value={ref ?? ""}
              onChange={(v) => {
                if (v === ref) return;
                setPicked(v);
                setOverrides({});
              }}
              options={samples.data?.items.map((s) => ({ value: s.ref, label: s.label })) ?? []}
              placeholder="Loading samples…"
              className={FIELD}
            />
          </fieldset>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${uid}-payment`} className="text-[12px] text-ink-4">
              Payment terms
            </label>
            <Select
              id={`${uid}-payment`}
              value={overrides.payment ?? sample?.attributes.payment?.[0] ?? ""}
              onChange={(v) => setOverrides((o) => ({ ...o, payment: v }))}
              options={PAYMENTS}
              className={FIELD}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={`${uid}-container`} className="text-[12px] text-ink-4">
              Container
            </label>
            <Select
              id={`${uid}-container`}
              value={overrides.container ?? sample?.attributes.container?.[0] ?? ""}
              onChange={(v) => setOverrides((o) => ({ ...o, container: v }))}
              options={CONTAINERS}
              className={FIELD}
            />
          </div>
        </div>

        {preview.isError ? (
          <ErrorState error={preview.error} onRetry={() => preview.refetch()} />
        ) : !p ? (
          <div className="flex flex-col gap-2">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-10" />)}</div>
        ) : (
          <section aria-label="Preview result" aria-live="polite" className="flex flex-col gap-3">
            <div className="text-[13.5px]">
              <strong className="font-semibold">{p.required.length} {p.required.length === 1 ? "document" : "documents"} required</strong>
              <span className="text-ink-4"> · {p.blocks} block the shipment · {p.warns} warn</span>
            </div>
            <ul className="m-0 flex list-none flex-col overflow-hidden rounded-card border border-hairline p-0">
              {p.required.map(({ rule }) => (
                <li key={rule.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-canvas px-3.5 py-2.5 first:border-t-0">
                  <span className="min-w-0">
                    <span className="block text-[13.5px] font-medium">{rule.document}</span>
                    <span className="block text-[12px] text-ink-4">
                      {rule.issuer} · {rule.lead_days} d before {rule.anchor} · <span className="mono">{rule.condition}</span>
                    </span>
                  </span>
                  <span className={cn("text-[12px] font-medium", rule.if_missing === "blocks" ? "text-block-ink" : "text-warn-ink")}>
                    {rule.if_missing === "blocks" ? "Blocks" : "Warns"}
                  </span>
                </li>
              ))}
              {p.required.length === 0 && <li className="px-3.5 py-3 text-[13px] text-ink-4">No rule in this pack applies to this shipment.</li>}
            </ul>
            {p.skipped.length > 0 && (
              <details className="rounded-card border border-hairline px-3.5 py-2.5 text-[13px]">
                <summary className="cursor-pointer text-ink-3">{p.skipped.length} {p.skipped.length === 1 ? "rule doesn’t" : "rules don’t"} apply</summary>
                <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
                  {p.skipped.map(({ rule, reason }) => (
                    <li key={rule.id} className="text-[12.5px]">
                      <span className="text-ink-2">{rule.document}</span> <span className="text-ink-4">· {reason}</span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <p className="m-0 text-[12px] text-ink-4">Worked out from this pack’s rules, including unpublished changes. The same rules decide each shipment’s required documents.</p>
          </section>
        )}
      </div>
    </Dialog>
  );
}
