"use client";

import { useState } from "react";
import { useRulePacks, type PackCountry, type RulePackSummary } from "@/lib/api/rule-packs";
import { cn } from "@/lib/cn";
import { PageBody, PageHeader } from "@/components/shell/panel";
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
  const [picked, setPicked] = useState<string | undefined>(undefined);
  const [country, setCountry] = useState("all");
  const [creating, setCreating] = useState(false);
  const [library, setLibrary] = useState(false);

  const all = packs.data ?? [];
  const selected = picked ?? all[0]?.id;
  const countries: PackCountry[] = [];
  for (const p of all) if (!countries.some((c) => c.code === p.country.code)) countries.push(p.country);
  // the global default first, then country packs in the order they appear
  countries.sort((a, b) => Number(b.code === "_global") - Number(a.code === "_global"));
  const shown = country === "all" ? all : all.filter((p) => p.country.code === country);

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
            {packs.data && (
              <Segmented
                label="Country pack"
                className="self-start"
                value={country}
                onChange={setCountry}
                items={[
                  { key: "all", label: "All packs", count: all.length },
                  ...countries.map((c) => ({ key: c.code, label: c.code === "_global" ? "Global default" : c.name, count: all.filter((p) => p.country.code === c.code).length })),
                ]}
              />
            )}
            <section aria-label="Your rule packs" className="grid grid-cols-[repeat(auto-fit,minmax(min(250px,100%),1fr))] gap-3">
              {!packs.data
                ? [0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-[196px] rounded-card" />)
                : shown.map((p, i) => <PackCard key={p.id} p={p} i={i} on={p.id === selected} onPick={() => setPicked(p.id)} />)}
            </section>
            {packs.data && all.length === 0 ? (
              <EmptyState title="No rule packs yet">Add one from the library, or start a new pack for one of your lanes.</EmptyState>
            ) : (
              <PackEditor id={selected} />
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
