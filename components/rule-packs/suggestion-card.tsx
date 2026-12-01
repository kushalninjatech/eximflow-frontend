"use client";

import Link from "next/link";
import { useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { useAcceptSuggestion, useRejectSuggestion, type RulePack, type RuleSuggestion } from "@/lib/api/rule-packs/legacy";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { AiMark, Confidence } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { RuleDialog } from "./rule-dialog";

const STATE = {
  pending: { label: "Awaiting your approval", className: "text-warn-ink" },
  accepted: { label: "Added · publish to apply", className: "text-ok-ink" },
  rejected: { label: "Rejected", className: "text-ink-4" },
} as const;

export function SuggestionCard({ s, pack }: { s: RuleSuggestion; pack: RulePack }) {
  const accept = useAcceptSuggestion();
  const reject = useRejectSuggestion();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const busy = accept.isPending || reject.isPending;
  const state = s.status === "accepted" && !pack.has_unpublished_changes ? { label: "Added · published", className: "text-ok-ink" } : STATE[s.status];
  const fields = [
    ["When", s.rule.condition],
    ["Require", s.rule.document],
    ["Issuer", s.rule.issuer],
    ["Lead days", String(s.rule.lead_days)],
    ["Anchor", s.rule.anchor],
  ];

  const doAccept = (rule?: RuleSuggestion["rule"]) =>
    accept.mutate(
      { id: s.id, rule },
      {
        onSuccess: () => {
          setEditing(false);
          toast(`Added to ${pack.name} · publish ${pack.next_version} to apply`);
        },
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  return (
    <section aria-label={`Suggested rule: ${s.rule.document}`} className="rounded-card bg-ai-full p-px">
      <div className="flex flex-col gap-2.5 rounded-[11px] bg-white px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="flex flex-wrap items-center gap-2">
            <AiMark size={18} className="bg-gradient-to-br from-ai-cyan to-ai-coral" />
            <strong className="font-semibold">Suggested rule</strong>
            <span className="text-[12.5px] text-ink-4">{s.source_label}</span>
          </span>
          <span className={cn("text-[12px] font-medium", state.className)}>{state.label}</span>
        </div>
        <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2">
          {fields.map(([k, v]) => (
            <div key={k} className="rounded-control border border-hairline px-2.5 py-2">
              <dt className="text-[11.5px] text-ink-4">{k}</dt>
              <dd className={cn("m-0 mt-0.5 break-words text-[13px]", k === "When" && "mono text-[12.5px]")}>{v}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 text-[12.5px] text-ink-3">{s.reason}</p>
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2 text-[12px] text-ink-4">
            <span>Evidence</span>
            <Confidence value={s.confidence} />
          </div>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {s.evidence.map((e, i) => (
              <li key={i} className="rounded-control bg-subtle px-2.5 py-2 text-[12.5px]">
                <span className="text-ink-2">“{e.quote}”</span>
                <span className="mt-0.5 block text-[12px] text-ink-4">
                  {e.shipment_ref ? (
                    <>
                      {e.source_label.replace(` · ${e.shipment_ref}`, "")} ·{" "}
                      <Link href={`/shipments/${e.shipment_ref}`} className="mono">{e.shipment_ref}</Link>
                    </>
                  ) : (
                    e.source_label
                  )}
                </span>
              </li>
            ))}
          </ul>
        </div>
        {s.status === "pending" && (
          <div className="flex flex-wrap gap-1.5">
            <Button variant="primary" className="h-[30px] max-shell:h-11" disabled={busy} onClick={() => doAccept()}>
              {accept.isPending ? "Adding…" : "Add to pack"}
            </Button>
            <Button className="h-[30px] max-shell:h-11" disabled={busy} onClick={() => setEditing(true)}>Edit first</Button>
            <Button
              variant="ghost"
              className="h-[30px] max-shell:h-11"
              disabled={busy}
              onClick={() =>
                reject.mutate(s.id, {
                  onSuccess: () => toast("Suggestion rejected · it won’t be suggested again for this pack", { tone: "info" }),
                  onError: (e) => toast(errorMessage(e), { tone: "block" }),
                })
              }
            >
              Reject
            </Button>
          </div>
        )}
      </div>
      {editing && (
        <RuleDialog
          title="Edit suggested rule"
          initial={s.rule}
          primaryLabel="Add to pack"
          pending={accept.isPending}
          onSave={(rule) => doAccept(rule)}
          onClose={() => setEditing(false)}
        />
      )}
    </section>
  );
}
