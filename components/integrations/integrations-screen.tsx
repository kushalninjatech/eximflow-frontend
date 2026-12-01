"use client";

import { useState } from "react";
import { useIntegrations, type Integration } from "@/lib/api/integrations/legacy";
import { cn } from "@/lib/cn";
import { useNow } from "@/lib/use-now";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { SearchField } from "@/components/search/find";
import { Button } from "@/components/ui/button";
import { EmptyState, ErrorState, Segmented, Skeleton } from "@/components/ui/primitives";
import { Glyph, IntegrationCard, Spinner } from "./integration-card";
import { ManageSheet } from "./manage-sheet";
import { TABS, connectedCount, matchesIntegration, syncStamp, visibleIntegrations, type IntegrationsTab } from "./view";
import { useIntegrationActions, type IntegrationActions } from "./use-actions";

export function IntegrationsScreen() {
  const q = useIntegrations();
  const actions = useIntegrationActions();
  const [tab, setTab] = useState<IntegrationsTab>("all");
  const [managing, setManaging] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const items = q.data?.items ?? [];
  const searching = !!query.trim();
  const featured = items.find((i) => i.featured && matchesIntegration(i, query));
  const cards = visibleIntegrations(items, tab).filter((i) => matchesIntegration(i, query));
  const managed = items.find((i) => i.provider === managing) ?? null;

  return (
    <>
      <PageHeader
        title="Integrations"
        meta={q.data ? `${connectedCount(items)} connected · AI only works with what you connect here` : undefined}
        actions={
          <>
            <Segmented label="Filter integrations" items={TABS} value={tab} onChange={setTab} />
            <SearchField value={query} onChange={setQuery} placeholder="Search apps" label="Search integrations" className="w-full md:w-[220px]" />
          </>
        }
      />
      <PageBody className="gap-[22px]">
        {q.isError ? (
          <ErrorState error={q.error} onRetry={() => q.refetch()} />
        ) : !q.data ? (
          <Loading />
        ) : (
          <>
            <p className="m-0 text-[13px] text-ink-4 md:hidden">{connectedCount(items)} connected · AI only works with what you connect here</p>
            {featured && <FeaturedConnector i={featured} actions={actions} onManage={() => setManaging(featured.provider)} />}
            {cards.length === 0 ? (
              searching ? (
                featured ? null : (
                  <EmptyState title={`No apps match “${query.trim()}”`}>Search looks at the app’s name, category and what it does. Try another word, or ask us for the app you need.</EmptyState>
                )
              ) : (
                <EmptyState title="Nothing in this group yet">Try another filter, or ask us for the app you need.</EmptyState>
              )
            ) : (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-3.5">
                {cards.map((i, k) => (
                  <IntegrationCard key={i.provider} i={i} delay={k * 0.04} actions={actions} onManage={(x) => setManaging(x.provider)} />
                ))}
              </div>
            )}
            <p className="m-0 text-[12.5px] text-ink-4">
              Email and WhatsApp connections are made per user through Composio. Inbound messages are read as data only; nothing is sent from a connected account without an approval rule.
            </p>
          </>
        )}
      </PageBody>
      <ManageSheet i={managed} onClose={() => setManaging(null)} actions={actions} />
    </>
  );
}

/** Tally local connector, shown on its own above the grid. */
function FeaturedConnector({ i, actions, onManage }: { i: Integration; actions: IntegrationActions; onManage: () => void }) {
  const now = useNow(30_000);
  const online = i.status === "connected";
  const syncing = actions.syncing.has(i.provider);
  const connecting = actions.connecting.has(i.provider);
  return (
    <section aria-label="Tally connector" className="flex animate-up flex-wrap items-center justify-between gap-[18px] rounded-card border border-hairline bg-gradient-to-b from-subtle to-white p-[18px]">
      <div className="flex min-w-0 flex-[1_1_360px] items-center gap-3.5">
        <Glyph initials={i.initials} size="lg" dark />
        <div className="min-w-0">
          <h2 className="m-0 text-[14px] font-semibold">{i.name}</h2>
          <p className="m-0 mt-0.5 text-[13px] text-ink-3">{i.description}</p>
        </div>
      </div>
      <dl className="m-0 grid grid-flow-col grid-rows-[auto_auto] gap-x-[22px] gap-y-1.5 text-[12.5px] max-sm:w-full max-sm:grid-flow-row max-sm:grid-cols-[auto_1fr] max-sm:grid-rows-none">
        <dt className="text-ink-4">Status</dt>
        <dd className={cn("m-0 flex items-center gap-1.5 font-medium", online ? "text-ok-ink" : i.status === "needs_attention" ? "text-warn-ink" : "text-ink-3")}>
          <span className={cn("size-[7px] rounded-full", online ? "bg-ok" : i.status === "needs_attention" ? "bg-warn" : "bg-ink-5")} aria-hidden="true" />
          {connecting ? "Connecting…" : online ? "Online" : i.status === "needs_attention" ? "Needs attention" : "Not connected"}
        </dd>
        <dt className="text-ink-4">Last sync</dt>
        <dd className="mono m-0" suppressHydrationWarning>{i.last_sync ? syncStamp(i.last_sync, now) : "—"}</dd>
        <dt className="text-ink-4">Company</dt>
        <dd className="m-0">{i.account ?? "Not stated"}</dd>
      </dl>
      <div className="flex gap-2">
        {online ? (
          <Button variant="secondary" size="lg" className="max-md:h-11" disabled={syncing} onClick={() => actions.sync(i)}>
            {syncing && <Spinner />}
            {syncing ? "Syncing…" : "Sync now"}
          </Button>
        ) : (
          <Button variant="secondary" size="lg" className="max-md:h-11" disabled={connecting} onClick={() => actions.connect(i)}>
            {connecting && <Spinner />}
            {connecting ? "Connecting…" : "Connect"}
          </Button>
        )}
        <Button variant="primary" size="lg" className="max-md:h-11" onClick={onManage}>Settings</Button>
      </div>
    </section>
  );
}

function Loading() {
  return (
    <div className="flex flex-col gap-[22px]" aria-busy="true" aria-label="Loading integrations">
      <Skeleton className="h-[104px] rounded-card" />
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,320px),1fr))] gap-3.5">
        {Array.from({ length: 6 }, (_, k) => <Skeleton key={k} className="h-[210px] rounded-card" />)}
      </div>
    </div>
  );
}
