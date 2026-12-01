"use client";

import { useState, type FormEvent } from "react";
import { errorMessage } from "@/lib/api/core";
import { useDecideMemory, useParty, usePartyMemory, useUpdateParty, type MemoryItem, type PartyDetail } from "@/lib/api/parties/legacy";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button, ButtonLink } from "@/components/ui/button";
import { IconArrowLeft, IconDoc } from "@/components/ui/icons";
import { AiMark, Card, ErrorState, Pill, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { initialsOf } from "@/components/orders/views/parts";
import { channelInfo, locationOf, openText, statText, typeLabel } from "./party-groups";

function Header({ p }: { p: PartyDetail }) {
  const first = p.identifiers[0];
  return (
    <div className="flex animate-up flex-wrap items-start justify-between gap-3">
      <div className="flex min-w-0 items-center gap-3">
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-[11px] bg-line-soft font-semibold text-ink-2">
          {initialsOf(p.name)}
        </span>
        <div className="min-w-0">
          <h2 className="m-0 text-[19px] font-semibold tracking-[-0.015em]">{p.name}</h2>
          <div className="mt-0.5 text-[13px] text-ink-4">
            {typeLabel(p.type)} · {locationOf(p)}
            {first && (
              <>
                {" · "}
                <span className="mono">
                  {first.label} {first.value}
                </span>
              </>
            )}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {p.open_count !== null && (
          <ButtonLink href="/shipments" variant="secondary" className="max-shell:h-11">
            {openText(p)}
          </ButtonLink>
        )}
        <ButtonLink href={`/purser?q=${encodeURIComponent(`What should I know about ${p.name}?`)}`} variant="secondary" className="max-shell:h-11">
          <AiMark size={12} className="rounded-[4px]" />
          Ask Purser
        </ButtonLink>
      </div>
    </div>
  );
}

/** Registration and tax identifiers, labelled by the party's country pack. */
function Identifiers({ p }: { p: PartyDetail }) {
  if (p.identifiers.length === 0) return null;
  return (
    <dl aria-label="Identifiers" className="m-0 flex flex-wrap gap-x-5 gap-y-1.5 text-[12.5px]">
      {p.identifiers.map((i) => (
        <div key={i.label} className="flex gap-1.5">
          <dt className="text-ink-4">{i.label}</dt>
          <dd className="mono m-0 text-ink">{i.value}</dd>
        </div>
      ))}
      <div className="flex gap-1.5">
        <dt className="text-ink-4">Country</dt>
        <dd className="mono m-0 text-ink">{p.country}</dd>
      </div>
    </dl>
  );
}

function Contacts({ p }: { p: PartyDetail }) {
  return (
    <Card aria-label="Contacts" className="flex min-w-0 flex-[1_1_300px] flex-col gap-2.5 px-4 py-3.5">
      <h3 className="m-0 text-[13px] font-semibold">Contacts</h3>
      <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
        {p.contacts.map((c) => {
          const ch = channelInfo(c.channel);
          return (
            <li key={c.id} className="flex items-center justify-between gap-2.5 border-t border-canvas pt-2">
              <span className="min-w-0">
                <span className="block text-[13.5px]">{c.name}</span>
                <span className="block text-[12px] text-ink-4">
                  {c.role} · <span className="mono">{c.address}</span>
                </span>
              </span>
              <span className={cn("shrink-0 rounded px-[7px] py-0.5 text-[11px] font-semibold", ch.badge)}>{ch.label}</span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-canvas pt-2.5 text-[12.5px] text-ink-3">
        <span>
          Preferred: <strong className="font-medium text-ink">{channelInfo(p.preferred_channel).label}</strong>
        </span>
        <span>
          Language: <strong className="font-medium text-ink">{p.languages.join(", ")}</strong>
        </span>
        <span>
          Hours: <strong className="font-medium text-ink">{p.hours}</strong>
        </span>
      </div>
    </Card>
  );
}

function DocumentRules({ p, memory }: { p: PartyDetail; memory?: MemoryItem[] }) {
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const update = useUpdateParty(p.id);
  const toast = useToast();
  const pending = new Set(memory?.filter((m) => m.status === "proposed").map((m) => m.id));

  const save = (e: FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t) return;
    update.mutate(
      {
        document_rules: [
          ...p.document_rules.map((r) => ({ id: r.id, text: r.text, source: r.source, memory_id: r.memory_id })),
          { text: t, source: `Set by you · ${formatDate(new Date().toISOString())}` },
        ],
      },
      {
        onSuccess: () => {
          setText("");
          setAdding(false);
          toast("Rule added · used on every document pack");
        },
        onError: (err) => toast(errorMessage(err), { tone: "block" }),
      },
    );
  };

  return (
    <Card aria-label="Document rules" className="flex min-w-0 flex-[1_1_300px] flex-col gap-2 px-4 py-3.5">
      <div className="flex items-center justify-between">
        <h3 className="m-0 text-[13px] font-semibold">Document rules</h3>
        {!adding && (
          <Button size="sm" onClick={() => setAdding(true)} className="h-[26px] px-[9px] text-[12px] max-shell:h-11">
            Add rule
          </Button>
        )}
      </div>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {p.document_rules.map((r) => {
          const notUsed = !!r.memory_id && pending.has(r.memory_id);
          return (
            <li key={r.id} className="flex items-start gap-2.5 border-t border-canvas pt-2">
              <IconDoc size={14} className="mt-[3px] shrink-0 text-ink-4" />
              <span className="flex-1 text-[13px]">
                {r.text}
                <span className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-ink-4">
                  {r.source}
                  {notUsed && <Pill tone="warn" className="px-1.5 py-0 text-[10.5px]">Not used yet</Pill>}
                </span>
              </span>
            </li>
          );
        })}
      </ul>
      {adding && (
        <form onSubmit={save} className="flex flex-col gap-2 border-t border-canvas pt-2.5">
          <label className="flex flex-col gap-1 text-[12px] text-ink-4">
            New document rule
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="e.g. Packing list shows net and gross weight per drum"
              className="h-8 rounded-control border border-control px-2.5 text-[13px] text-ink outline-none focus:border-action max-shell:h-11"
            />
          </label>
          <div className="flex gap-2">
            <Button type="submit" variant="primary" size="sm" disabled={!text.trim() || update.isPending} className="max-shell:h-11">
              {update.isPending ? "Saving…" : "Save rule"}
            </Button>
            <Button size="sm" onClick={() => setAdding(false)} className="max-shell:h-11">
              Cancel
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}

function Memory({ partyId, partyName, memory, loading, error, onRetry }: { partyId: string; partyName: string; memory?: MemoryItem[]; loading: boolean; error: unknown; onRetry: () => void }) {
  const decide = useDecideMemory(partyId);
  const toast = useToast();
  const waiting = memory?.filter((m) => m.status === "proposed").length ?? 0;
  const note = !memory || memory.length === 0 ? "" : waiting ? `${waiting} waiting for you to confirm · only confirmed facts are used` : "All confirmed · used on every draft";

  const act = (m: MemoryItem, decision: "confirm" | "reject") =>
    decide.mutate(
      { id: m.id, decision },
      {
        onSuccess: () => toast(decision === "confirm" ? "Confirmed · used on future drafts" : "Forgotten · it won’t be used"),
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  return (
    <section aria-label="Learned from your history" className="rounded-card bg-ai-full p-px">
      <div className="flex flex-col gap-2 rounded-[11px] bg-white px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 flex items-center gap-2 text-[14px] font-semibold">
            <AiMark size={14} />
            Learned from your history
          </h3>
          <span className="text-[12.5px] text-ink-4" aria-live="polite">{note}</span>
        </div>
        {error ? (
          <ErrorState error={error} onRetry={onRetry} />
        ) : loading || !memory ? (
          <div className="flex flex-col gap-2">
            {[0, 1].map((i) => <Skeleton key={i} className="h-14" />)}
          </div>
        ) : memory.length === 0 ? (
          <p className="m-0 py-3 text-[13px] text-ink-4">Nothing learned about {partyName} yet. Facts show up here after a few emails, corrections or payments.</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {memory.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "flex flex-wrap items-center justify-between gap-x-3.5 gap-y-2 rounded-[9px] px-3 py-2.5",
                  m.status === "proposed" ? "border border-dashed border-warn-line bg-[#FFFCF5]" : "bg-subtle",
                  m.status === "rejected" && "opacity-55",
                )}
              >
                <span className="min-w-0 flex-[1_1_300px]">
                  <span className={cn("text-[13.5px]", m.status === "rejected" && "line-through")}>{m.text}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-4">
                    {m.learned_by} · {m.evidence}
                    {m.status === "proposed" && <Pill tone="warn" className="px-1.5 py-0 text-[10.5px]">Not used yet</Pill>}
                  </span>
                </span>
                {m.status === "proposed" ? (
                  <span className="flex gap-1.5">
                    <Button variant="primary" size="sm" aria-label={`Confirm: ${m.text}`} onClick={() => act(m, "confirm")} disabled={decide.isPending} className="max-shell:h-11">
                      Confirm
                    </Button>
                    <Button size="sm" aria-label={`Forget: ${m.text}`} onClick={() => act(m, "reject")} disabled={decide.isPending} className="max-shell:h-11">
                      Forget
                    </Button>
                  </span>
                ) : (
                  <span className={cn("inline-flex items-center gap-1.5 text-[12px] font-medium", m.status === "confirmed" ? "text-ok-ink" : "text-ink-4")}>
                    <span aria-hidden="true" className={cn("size-1.5 rounded-full", m.status === "confirmed" ? "bg-ok-ink" : "bg-ink-4")} />
                    {m.status === "confirmed" ? "Confirmed · in use" : "Forgotten"}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

/** The party's detail. In the split view it has a back link on phones; in a sheet the sheet's Close does that. */
export function PartyDetailPanel({ id, onBack }: { id: string; onBack?: () => void }) {
  const party = useParty(id);
  const memory = usePartyMemory(id);
  const p = party.data;

  return (
    <section aria-label="Party detail" className="flex min-w-0 flex-[999_1_480px] flex-col gap-[18px] px-7 pb-10 pt-[22px] max-shell:px-4 max-shell:pt-3">
      {onBack && (
        <button type="button" onClick={onBack} className="flex h-11 items-center gap-2 self-start text-[13px] font-medium text-action shell:hidden">
          <IconArrowLeft size={14} />
          All parties
        </button>
      )}
      {party.isError ? (
        <ErrorState error={party.error} onRetry={() => party.refetch()} />
      ) : !p ? (
        <div className="flex flex-col gap-3" aria-label="Loading party">
          <Skeleton className="h-11 w-72" />
          <Skeleton className="h-20 rounded-card" />
          <Skeleton className="h-48 rounded-card" />
        </div>
      ) : (
        <>
          <Header p={p} />
          <Identifiers p={p} />
          <div className="grid grid-cols-2 gap-2.5 md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
            {p.stats.map((s) => (
              <Card key={s.label} className="min-w-0 px-3.5 py-3">
                <div className="text-[12px] text-ink-4">{s.label}</div>
                <div className="mono mt-1 text-[18px] font-medium">{statText(s)}</div>
              </Card>
            ))}
          </div>
          <div className="flex flex-wrap gap-3.5">
            <Contacts p={p} />
            <DocumentRules p={p} memory={memory.data} />
          </div>
          <Memory partyId={p.id} partyName={p.name} memory={memory.data} loading={memory.isLoading} error={memory.error} onRetry={() => memory.refetch()} />
        </>
      )}
    </section>
  );
}
