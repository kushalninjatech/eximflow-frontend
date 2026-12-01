"use client";

import { useState } from "react";
import { usePauseAll, useAutomations, type Automation, type AutomationsKpis } from "@/lib/api/automations/legacy";
import { errorMessage } from "@/lib/api/core/errors";
import { formatNumber } from "@/lib/format";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { SearchField } from "@/components/search/find";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/overlay";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { AutomationCard } from "./automation-card";
import { LearnedPanel } from "./learned-panel";
import { NeverAutomatic } from "./never-automatic";
import { pct } from "./parts";

function kpiTiles(k: AutomationsKpis) {
  return [
    { label: "Tasks done today", value: String(k.tasks_today), sub: `${k.tasks_without_you} without needing you` },
    { label: "Auto-accepted accuracy", value: pct(k.auto_accuracy, 1), sub: `last 30 days · ${formatNumber(k.fields_checked)} fields` },
    { label: "Approved without edits", value: pct(k.approved_without_edits), sub: "of drafts you reviewed" },
    { label: "Time saved this week", value: `~${k.hours_saved_week} h`, sub: "estimated from tasks done" },
  ];
}

/** ⌘F search over the automation cards: name, the job it does, its skills and the actions it takes. */
export function matchesAutomation(a: Automation, query: string): boolean {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = [a.name, a.job, ...a.skills, ...a.rules.map((r) => r.label)].join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}

export function AutomationsScreen() {
  const q = useAutomations();
  const pause = usePauseAll();
  const toast = useToast();
  const [confirmPause, setConfirmPause] = useState(false);
  const [query, setQuery] = useState("");
  const d = q.data;
  const shown = d?.automations.filter((a) => matchesAutomation(a, query)) ?? [];
  const keys = d?.automations.map((a) => a.key) ?? [];
  const allPaused = !!d && d.automations.length > 0 && d.automations.every((a) => a.paused);

  const setPaused = (paused: boolean) =>
    pause.mutate(
      { keys, paused },
      {
        onSuccess: () => {
          setConfirmPause(false);
          toast(paused ? "All automations paused" : "Automations resumed", { tone: paused ? "info" : "ok" });
        },
        onError: (e) => toast(errorMessage(e), { tone: "block" }),
      },
    );

  return (
    <>
      <PageHeader
        title="Automations"
        meta="Choose what runs on its own and what waits for you"
        actions={
          d &&
          (allPaused ? (
            <Button variant="secondary" disabled={pause.isPending} onClick={() => setPaused(false)} className="max-md:h-11">
              Resume all automations
            </Button>
          ) : (
            <Button variant="danger" disabled={pause.isPending || keys.length === 0} onClick={() => setConfirmPause(true)} className="max-md:h-11">
              Pause all automations
            </Button>
          ))
        }
      />
      <PageBody className="gap-[22px]">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !d ? (
          <Loading />
        ) : (
          <>
            {allPaused && (
              <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-warn-line bg-warn-tint px-4 py-3 text-[13px] text-warn-ink">
                <span><strong className="font-semibold">All automations are paused.</strong> Nothing runs on its own; new work waits in Approvals.</span>
                <Button variant="secondary" size="sm" className="max-md:h-11" disabled={pause.isPending} onClick={() => setPaused(false)}>Resume all</Button>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
              {kpiTiles(d.kpis).map((k, i) => (
                <div key={k.label} className="lift animate-up rounded-card border border-hairline bg-white px-4 py-3.5" style={{ animationDelay: `${i * 0.05}s` }}>
                  <div className="text-[12.5px] text-ink-3">{k.label}</div>
                  <div className="mono mt-1.5 text-[26px] font-medium tracking-[-0.02em]">{k.value}</div>
                  <div className="mt-0.5 text-[12px] text-ink-4">{k.sub}</div>
                </div>
              ))}
            </div>

            <LearnedPanel items={d.learned} />

            {d.automations.length === 0 ? (
              <EmptyState title="No automations yet">Connect your inbox in Integrations to start the Smart inbox.</EmptyState>
            ) : (
              <section aria-labelledby="automations-list-title" className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 id="automations-list-title" className="m-0 text-[14px] font-semibold">
                    Your automations <span className="mono font-normal text-ink-4">{query.trim() ? `${shown.length} of ${d.automations.length}` : d.automations.length}</span>
                  </h2>
                  <SearchField value={query} onChange={setQuery} placeholder="Search automations" label="Search automations" className="w-full md:w-[260px]" />
                </div>
                {shown.length === 0 ? (
                  <EmptyState title={`No automations match “${query.trim()}”`}>Search looks at the automation’s name, what it does and the actions it takes.</EmptyState>
                ) : (
                  <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,400px),1fr))] gap-3.5">
                    {shown.map((a, i) => (
                      <AutomationCard key={a.key} a={a} delay={0.1 + i * 0.05} />
                    ))}
                  </div>
                )}
              </section>
            )}

            <NeverAutomatic items={d.never_automatic} />
          </>
        )}
      </PageBody>

      <Dialog open={confirmPause} onClose={() => setConfirmPause(false)} title="Pause all automations?">
        <div className="flex flex-col gap-4 px-5 py-4 text-[13.5px] text-ink-2">
          <p className="m-0">
            Nothing will run on its own until you resume. Incoming email and documents are still collected, and anything that needs doing waits for you in Approvals.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" onClick={() => setConfirmPause(false)}>Keep running</Button>
            <Button variant="danger" disabled={pause.isPending} onClick={() => setPaused(true)}>
              {pause.isPending ? "Pausing…" : "Pause all"}
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-[22px]" aria-busy="true" aria-label="Loading automations">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[92px] rounded-card" />)}
      </div>
      <Skeleton className="h-[188px] rounded-card" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,400px),1fr))] gap-3.5">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[300px] rounded-card" />)}
      </div>
    </div>
  );
}
