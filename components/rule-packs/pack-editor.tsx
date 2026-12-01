"use client";

import { useState } from "react";
import { errorMessage } from "@/lib/api/core/errors";
import { isSearch, ruleMatches, toInput, useRulePack, useRuleSuggestions, useUpdateRulePack, type Rule, type RuleInput, type RulePack } from "@/lib/api/rule-packs/legacy";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { AiLabel, EmptyState, ErrorState, Pill, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { EMPTY_RULE, RuleDialog } from "./rule-dialog";
import { SuggestionCard } from "./suggestion-card";
import { TestDialog } from "./test-dialog";

const COLS = "grid-cols-[1.6fr_1.8fr_1.2fr_.6fr_1.5fr_.7fr_36px]";

function MissingLabel({ r }: { r: Rule }) {
  return <span className={cn("text-[12px] font-medium", r.if_missing === "blocks" ? "text-block-ink" : "text-warn-ink")}>{r.if_missing === "blocks" ? "Blocks" : "Warns"}</span>;
}

function RuleBadges({ r }: { r: Rule }) {
  if (!r.draft && !r.from_suggestion) return null;
  return (
    <span className="ml-1.5 inline-flex flex-wrap items-center gap-1.5 align-middle">
      {r.from_suggestion && <AiLabel>Suggested by AI</AiLabel>}
      {r.draft && <Pill tone="info" className="px-1.5 py-0 text-[10.5px]">Unpublished</Pill>}
    </span>
  );
}

function PencilIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" />
    </svg>
  );
}

/** Rules shown for a search: the matching ones, or all of them (with a note) when none match. */
export function visibleRules(rules: Rule[], query: string): { items: { r: Rule; i: number }[]; note: string | null } {
  const all = rules.map((r, i) => ({ r, i }));
  if (!isSearch(query) || rules.length === 0) return { items: all, note: null };
  const hits = all.filter(({ r }) => ruleMatches(r, query));
  if (!hits.length) return { items: all, note: `No rules in this pack mention “${query}” · showing all ${rules.length}` };
  return { items: hits, note: `${hits.length} of ${rules.length} ${rules.length === 1 ? "rule matches" : "rules match"} “${query}”` };
}

function Editor({ pack, query }: { pack: RulePack; query: string }) {
  const update = useUpdateRulePack();
  const suggestions = useRuleSuggestions();
  const toast = useToast();
  const [editing, setEditing] = useState<{ index: number | null; rule: RuleInput } | null>(null);
  const [testing, setTesting] = useState(false);
  const mine = (suggestions.data ?? []).filter((s) => s.pack_id === pack.id).sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));

  const save = (rules: RuleInput[], message: string) =>
    update.mutate(
      { id: pack.id, body: { rules, publish: false } },
      {
        onSuccess: () => {
          setEditing(null);
          toast(message);
        },
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  const publish = () =>
    update.mutate(
      { id: pack.id, body: { rules: pack.rules.map(toInput), publish: true } },
      {
        onSuccess: (p) => toast(`Published ${p.version} · applies to new and open shipments on this lane`),
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  const open = (index: number) => setEditing({ index, rule: toInput(pack.rules[index]) });
  const visible = visibleRules(pack.rules, query);

  return (
    <section aria-label="Rule pack editor" className="animate-up overflow-hidden rounded-card border border-hairline" style={{ animationDelay: "0.2s" }}>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line-soft px-4 py-3.5">
        <div className="min-w-0">
          <div className="text-[12px] text-ink-4">
            Editing · {pack.version} · updated {formatDate(pack.updated_at)} · {pack.country.code === "_global" ? "Global default" : `${pack.country.name} pack`}
          </div>
          <h2 className="m-0 mt-0.5 text-[18px] font-semibold tracking-[-0.015em]">{pack.name}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button className="h-[30px] text-[12.5px] max-shell:h-11" onClick={() => setTesting(true)}>Test on a shipment</Button>
          <Button
            variant="primary"
            className="h-[30px] text-[12.5px] max-shell:h-11"
            disabled={!pack.has_unpublished_changes || update.isPending}
            title={pack.has_unpublished_changes ? undefined : "No changes to publish"}
            onClick={publish}
          >
            Publish {pack.next_version}
          </Button>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line-soft bg-sunken px-4 py-2.5">
        <span className="mr-1 text-[12px] text-ink-4">Applies when</span>
        {pack.scope.map((t) => (
          <span key={t} className="mono rounded-md border border-control bg-white px-2 py-0.5 text-[12px]">{t}</span>
        ))}
      </div>

      {visible.note && (
        <p role="status" className="m-0 border-b border-line-soft px-4 py-2 text-[12.5px] text-ink-3">
          {visible.note}
        </p>
      )}
      {pack.rules.length === 0 ? (
        <EmptyState title="No rules yet">Add a condition to say which documents this lane needs, from whom and by when.</EmptyState>
      ) : (
        <>
          <div className="hidden overflow-x-auto shell:block">
            <div className="min-w-[1000px]" role="table" aria-label={`Rules in ${pack.name}`}>
              <div role="row" className={cn("grid gap-3.5 bg-subtle px-4 py-[9px] text-[12px] text-ink-4", COLS)}>
                {["Condition", "Required document", "Issuer", "Lead days", "Deadline anchor", "If missing", ""].map((h, i) => (
                  <span key={i} role="columnheader" className={cn(i === 3 && "text-right")}>{h}</span>
                ))}
              </div>
              {visible.items.map(({ r, i }) => (
                <div
                  key={r.id}
                  role="row"
                  onClick={() => open(i)}
                  className={cn("grid cursor-pointer items-center gap-3.5 border-t border-canvas px-4 py-2.5 text-[13px] transition-colors hover:bg-subtle", COLS, r.draft && "bg-action-tint/60")}
                >
                  <span role="cell" className="mono break-words text-[12px] text-ink-2">{r.condition}</span>
                  <span role="cell">{r.document}<RuleBadges r={r} /></span>
                  <span role="cell" className="text-ink-3">{r.issuer}</span>
                  <span role="cell" className="mono text-right">{r.lead_days}</span>
                  <span role="cell" className="mono text-[12px] text-ink-3">{r.anchor}</span>
                  <span role="cell"><MissingLabel r={r} /></span>
                  <span role="cell">
                    <button
                      type="button"
                      aria-label={`Edit rule: ${r.document}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        open(i);
                      }}
                      className="flex size-7 items-center justify-center rounded-md text-ink-4 hover:bg-canvas hover:text-ink"
                    >
                      <PencilIcon />
                    </button>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <ul className="m-0 flex list-none flex-col p-0 shell:hidden">
            {visible.items.map(({ r, i }) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => open(i)}
                  aria-label={`Edit rule: ${r.document}`}
                  className={cn("flex w-full flex-col gap-[3px] border-t border-canvas px-4 py-[11px] text-left text-ink", r.draft ? "bg-action-tint/60" : "bg-white")}
                >
                  <span className="flex items-start justify-between gap-2">
                    <span className="text-[13.5px] font-medium">{r.document}</span>
                    <MissingLabel r={r} />
                  </span>
                  <span className="mono break-words text-[11.5px] text-ink-4">{r.condition}</span>
                  <span className="text-[12px] text-ink-3">{r.issuer} · {r.lead_days} d before {r.anchor}</span>
                  <RuleBadges r={r} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="border-t border-line-soft px-4 py-3">
        <Button variant="dashed" size="sm" className="max-shell:h-11" onClick={() => setEditing({ index: null, rule: EMPTY_RULE })}>+ Add condition</Button>
      </div>

      {mine.length > 0 && (
        <div className="flex flex-col gap-3 px-4 pb-4">
          {mine.map((s) => <SuggestionCard key={s.id} s={s} pack={pack} />)}
        </div>
      )}

      {editing && (
        <RuleDialog
          title={editing.index === null ? `Add a rule to ${pack.name}` : "Edit rule"}
          initial={editing.rule}
          primaryLabel="Save rule"
          pending={update.isPending}
          onClose={() => setEditing(null)}
          onSave={(rule) => {
            const rules = pack.rules.map(toInput);
            if (editing.index === null) rules.push(rule);
            else rules[editing.index] = { ...rule, id: rules[editing.index].id };
            save(rules, `Rule saved · publish ${pack.next_version} to apply`);
          }}
          onDelete={
            editing.index === null
              ? undefined
              : () => save(pack.rules.filter((_, j) => j !== editing.index).map(toInput), `Rule removed · publish ${pack.next_version} to apply`)
          }
        />
      )}
      {testing && <TestDialog pack={pack} onClose={() => setTesting(false)} />}
    </section>
  );
}

export function PackEditor({ id, query = "" }: { id: string | undefined; query?: string }) {
  const q = useRulePack(id);
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  if (!q.data) return <Skeleton className="h-[480px] rounded-card" />;
  return <Editor key={q.data.id} pack={q.data} query={query} />;
}
