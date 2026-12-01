"use client";

import { useDeferredValue, useState } from "react";
import { isSearch, useRulePacks, type PackCountry, type RulePackSummary } from "@/lib/api/rule-packs/legacy";
import { cn } from "@/lib/cn";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { SearchField } from "@/components/search/find";
import { Button } from "@/components/ui/button";
import { AiMark, EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { LibrarySheet, NewPackDialog } from "./pack-dialogs";
import { PackEditor } from "./pack-editor";

function PackCard({ p, on, i, onPick }: { p: RulePackSummary; on: boolean; i: number; onPick: () => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onPick}
      className={cn(
        "lift flex animate-up flex-col gap-2.5 rounded-card border bg-white px-4 py-3.5 text-left text-ink",
        on ? "border-action shadow-[0_0_0_3px_rgb(22_115_200/0.12)]" : "border-hairline",
      )}
      style={{ animationDelay: `${i * 0.05}s` }}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span className="truncate rounded bg-canvas px-1.5 py-px text-[11.5px] text-ink-3">{p.kind_label}</span>
        <span className="mono shrink-0 text-[11.5px] text-ink-5">
          {p.country.code === "_global" ? "Global" : p.country.code} · {p.version}
        </span>
      </span>
      <span className="text-[15px] font-semibold tracking-[-0.01em]">{p.name}</span>
      <span className="text-[12.5px] leading-[1.45] text-ink-4">{p.description}</span>
      <span className="mt-auto grid w-full grid-cols-3 gap-1.5 border-t border-canvas pt-2.5 text-[11.5px] text-ink-4">
        <span>Rules<span className="mono block text-[14px] text-ink">{p.rule_count}</span></span>
        <span>Docs<span className="mono block text-[14px] text-ink">{p.doc_count}</span></span>
        <span>Shipments<span className="mono block text-[14px] text-ink">{p.shipments_using}</span></span>
      </span>
      {(p.pending_suggestions > 0 || p.has_unpublished_changes) && (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-2">
          {p.pending_suggestions > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <AiMark size={10} className="rounded-[3px]" />
              {p.pending_suggestions} {p.pending_suggestions === 1 ? "suggestion" : "suggestions"}
            </span>
          )}
          {p.has_unpublished_changes && (
            <span className="inline-flex items-center gap-1.5 text-action">
              <span className="size-1.5 rounded-full bg-action" aria-hidden="true" />
              Unpublished changes
            </span>
          )}
        </span>
      )}
    </button>
  );
}

export function RulePacksScreen() {
  const packs = useRulePacks();
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim());
  const searching = isSearch(q);
  const found = useRulePacks(q);
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [country, setCountry] = useState("all");
  const [creating, setCreating] = useState(false);
  const [library, setLibrary] = useState(false);

  const all = packs.data ?? [];
  // Until the first results arrive, keep showing what was there rather than flashing an empty grid.
  const pool = searching ? (found.data ?? all) : all;
  const countries: PackCountry[] = [];
  for (const p of all) if (!countries.some((c) => c.code === p.country.code)) countries.push(p.country);
  // the global default first, then country packs in the order they appear
  countries.sort((a, b) => Number(b.code === "_global") - Number(a.code === "_global"));
  const shown = country === "all" ? pool : pool.filter((p) => p.country.code === country);
  // While searching, keep the picked pack only if it is still in the results.
  const selected = searching ? (shown.find((p) => p.id === picked) ?? shown[0])?.id : (picked ?? all[0]?.id);
  const noMatch = searching && !!found.data && shown.length === 0;

  return (
    <>
      <PageHeader
        title="Rule packs"
        meta="Which documents each lane needs, from whom, and by when"
        actions={
          <>
            <Button className="max-md:hidden" onClick={() => setLibrary(true)}>Browse library</Button>
            <Button variant="primary" className="max-shell:h-11" disabled={!packs.data} onClick={() => setCreating(true)}>New pack</Button>
          </>
        }
      />
      <PageBody className="gap-[22px]">
        {packs.isError ? (
          <ErrorState error={packs.error} onRetry={() => packs.refetch()} />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {packs.data && (
                <Segmented
                  label="Country pack"
                  value={country}
                  onChange={setCountry}
                  items={[
                    { key: "all", label: "All packs", count: pool.length },
                    ...countries.map((c) => ({ key: c.code, label: c.code === "_global" ? "Global default" : c.name, count: pool.filter((p) => p.country.code === c.code).length })),
                  ]}
                />
              )}
              <SearchField value={query} onChange={setQuery} placeholder="Search packs and rules" label="Search rule packs and rules" className="w-full md:ml-auto md:w-[280px]" />
            </div>
            <section aria-label="Your rule packs" className="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-3">
              {!packs.data
                ? [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[196px] rounded-card" />)
                : shown.map((p, i) => <PackCard key={p.id} p={p} i={i} on={p.id === selected} onPick={() => setPicked(p.id)} />)}
            </section>
            {packs.data && all.length === 0 ? (
              <EmptyState title="No rule packs yet">Add one from the library, or start a new pack for one of your lanes.</EmptyState>
            ) : noMatch ? (
              <EmptyState title={`No packs or rules match “${q}”`}>Search looks at pack names and descriptions, and at each rule’s document, condition, issuer and deadline.</EmptyState>
            ) : (
              <PackEditor id={selected} query={searching ? q : ""} />
            )}
          </>
        )}
      </PageBody>

      {creating && (
        <NewPackDialog
          countries={countries}
          onClose={() => setCreating(false)}
          onCreated={(p) => {
            setCreating(false);
            setCountry("all");
            setPicked(p.id);
          }}
        />
      )}
      <LibrarySheet
        open={library}
        onClose={() => setLibrary(false)}
        onAdded={(p) => {
          setLibrary(false);
          setCountry("all");
          setPicked(p.id);
        }}
      />
    </>
  );
}
