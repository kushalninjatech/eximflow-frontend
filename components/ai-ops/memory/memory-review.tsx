"use client";

// AI-07 Learned facts — facts, preferences and procedures the AI learned, waiting for a person to confirm (plan §6.10).
import Link from "next/link";
import { useMemo, useState } from "react";
import { useConfirmMemory, useMemoryList, useRejectMemory, type Memory, type MemoryFilters, type MemoryScope, type MemoryStatus } from "@/lib/api/memory";
import { canDecide, confidencePercent, conflictsOf, expiresSoon, groupForReview, hasConflict, isExpired, isLowConfidence, provenanceOf } from "@/lib/api/memory/logic";
import { useErrorText } from "@/lib/i18n/errors";
import { formatDate, formatRelative } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { AiMark } from "@/components/ai";
import { ErrorPanel } from "@/components/patterns";
import { Button, EmptyState, Segmented, TextInput, useToast } from "@/components/ui";
import { IconAlert, IconCheck, IconChevronRight, IconClose } from "@/components/ui/icons";
import { Chip, useActor, useAiT } from "../shared";

const STATUSES: (MemoryStatus | "all")[] = ["proposed", "confirmed", "rejected", "expired", "all"];
const SCOPES: (MemoryScope | "all")[] = ["all", "party", "product", "lane", "tenant", "user"];

function FactRow({ m, all, permissions, compact }: { m: Memory; all: Memory[]; permissions: readonly string[]; compact?: boolean }) {
  const { t, tx } = useAiT();
  const confirm = useConfirmMemory();
  const reject = useRejectMemory();
  const toast = useToast();
  const errorText = useErrorText();
  const now = useNow(60_000);
  const [noteOpen, setNoteOpen] = useState(false);
  const [note, setNote] = useState("");
  const pct = confidencePercent(m);
  const low = isLowConfidence(m);
  const conflicts = conflictsOf(m, all);
  const prov = provenanceOf(m);
  const decide = canDecide(m, permissions);
  const busy = confirm.isPending || reject.isPending;
  const run = (approved: boolean) => {
    const mut = approved ? confirm : reject;
    mut.mutate(
      { id: m.id, note: note.trim() || null },
      {
        onSuccess: () => toast(approved ? t("memory.confirmed", { text: m.text }) : t("memory.rejectedToast"), { tone: approved ? "ok" : "info" }),
        onError: (e) => toast(errorText(e), { tone: "block" }),
      },
    );
  };
  return (
    <li className="flex flex-col gap-2 px-4 py-3.5" data-memory={m.id}>
      <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
        <Chip>{tx(`memory.kinds.${m.kind}`)}</Chip>
        {m.status !== "proposed" && <Chip tone={m.status === "confirmed" ? "ok" : "neutral"}>{tx(`memory.statuses.${m.status}`)}</Chip>}
        {pct !== null && (
          <span className={cn("tabular-nums", low ? "font-medium text-warn-ink" : "text-ink-4")}>
            {t("memory.confident", { pct })}
            {low && ` · ${t("memory.lowConfidence")}`}
          </span>
        )}
        <span className="ms-auto text-ink-4">{formatRelative(m.created_at, now)}</span>
      </div>
      <p className="m-0 text-[13.5px] leading-5 text-ink">{m.text}</p>
      {!compact && (
        <div className="flex flex-col gap-1 text-[12px] text-ink-4">
          <span className="inline-flex items-center gap-1.5">
            <AiMark size={11} />
            {tx(`memory.sources.${m.source}`)}
          </span>
          {prov.length > 0 && (
            <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
              {prov.map((p, i) => (
                <li key={i}>
                  {p.summary}
                  {p.ref && <span className="mono ms-1 whitespace-nowrap text-ink-4">{p.ref}</span>}
                </li>
              ))}
            </ul>
          )}
          {m.valid_to && (
            <span className={cn(expiresSoon(m, now) && "font-medium text-warn-ink", isExpired(m, now) && "text-ink-4")}>{t("memory.validUntil", { date: formatDate(m.valid_to) })}</span>
          )}
          {m.decision_note && <span>{t("memory.noteShown", { note: m.decision_note })}</span>}
        </div>
      )}
      {hasConflict(m) && compact && (
        <p className="m-0 inline-flex items-center gap-1.5 text-[12px] font-medium text-warn-ink">
          <IconAlert size={11} />
          {t("memory.conflict")}
        </p>
      )}
      {hasConflict(m) && !compact && (
        <div className="rounded-control border border-warn-line bg-warn-tint p-2.5 text-[12.5px]">
          <div className="mb-1.5 flex items-center gap-1.5 font-medium text-warn-ink">
            <IconAlert size={12} />
            {t("memory.conflict")}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-md bg-panel px-2.5 py-2 text-ink-2">
              <div className="mb-0.5 text-[11px] font-medium text-ink-4">{t("memory.thisFact")}</div>
              {m.text}
            </div>
            {conflicts.map((c) => (
              <div key={c.id} className="rounded-md bg-panel px-2.5 py-2 text-ink-2">
                <div className="mb-0.5 text-[11px] font-medium text-ink-4">{t("memory.confirmedBefore")}</div>
                {c.text}
              </div>
            ))}
            {!conflicts.length && <div className="rounded-md bg-panel px-2.5 py-2 text-ink-4">{t("memory.conflictNotLoaded")}</div>}
          </div>
        </div>
      )}
      {decide && (
        <div className="flex flex-col gap-2">
          {noteOpen && <TextInput label={t("memory.note")} value={note} onChange={setNote} maxLength={1000} autoFocus />}
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" icon={<IconCheck size={12} />} onClick={() => run(true)} disabled={busy} className="max-md:h-11 pointer-coarse:h-11">
              {t("memory.confirm")}
            </Button>
            <Button size="sm" variant="ghost" icon={<IconClose size={11} />} onClick={() => run(false)} disabled={busy} className="max-md:h-11 pointer-coarse:h-11">
              {t("memory.reject")}
            </Button>
            {!noteOpen && (
              <Button size="sm" variant="link" onClick={() => setNoteOpen(true)} className="ms-1">
                {t("memory.addNote")}
              </Button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/** Compact panel for /automations ("N things learned this week"). */
export function MemoryPanel() {
  const { t } = useAiT();
  const actor = useActor();
  const list = useMemoryList({ status: "proposed" });
  const items = list.items;
  return (
    <section aria-labelledby="memory-panel-title" className="rounded-card border border-hairline bg-panel shadow-raise">
      <header className="flex items-start gap-3 border-b border-hairline px-4 py-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-ai-tint">
          <AiMark size={13} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="memory-panel-title" className="m-0 text-[13.5px] font-semibold">
            {t("memory.waiting", { count: items.length })}
          </h2>
          <p className="m-0 text-[12px] text-ink-4">{t("memory.panelHint")}</p>
        </div>
      </header>
      {list.query.isLoading ? (
        <div className="flex flex-col gap-2 p-4" aria-hidden="true">
          <div className="skeleton h-4 w-3/4 rounded" />
          <div className="skeleton h-4 w-1/2 rounded" />
        </div>
      ) : list.query.error ? (
        <ErrorPanel error={list.query.error} onRetry={() => list.query.refetch()} compact />
      ) : !items.length ? (
        <p className="m-0 px-4 py-6 text-center text-[13px] text-ink-4">{t("memory.empty")}</p>
      ) : (
        <ul className="m-0 list-none divide-y divide-hairline p-0">
          {items.slice(0, 3).map((m) => (
            <FactRow key={m.id} m={m} all={items} permissions={actor.permissions} compact />
          ))}
        </ul>
      )}
      <footer className="border-t border-hairline px-4 py-2.5">
        <Link href="/ai/memory" className="hit inline-flex items-center gap-1 text-[13px] font-medium">
          {t("memory.reviewAll")}
          <IconChevronRight size={11} className="rtl:-scale-x-100" />
        </Link>
      </footer>
    </section>
  );
}

/** The full review page body (/ai/memory): filters by status and scope, grouped by what the facts are about. */
export function MemoryReview({ status, scope, onStatus, onScope }: { status: MemoryStatus | "all"; scope: MemoryScope | "all"; onStatus: (s: MemoryStatus | "all") => void; onScope: (s: MemoryScope | "all") => void }) {
  const { t, tx } = useAiT();
  const actor = useActor();
  const filters: MemoryFilters = { status: status === "all" ? null : status, scope: scope === "all" ? null : scope };
  const list = useMemoryList(filters);
  const all = useMemoryList({ status: "confirmed" });
  const groups = useMemo(() => groupForReview(list.items), [list.items]);
  const known = useMemo(() => [...list.items, ...all.items], [list.items, all.items]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented label={t("memory.statusFilter")} value={status} onChange={onStatus} size="sm" items={STATUSES.map((s) => ({ key: s, label: s === "all" ? t("memory.all") : tx(`memory.statuses.${s}`) }))} className="max-md:flex-nowrap max-md:overflow-x-auto max-md:[&>button]:shrink-0 max-md:[&>button]:whitespace-nowrap" />
        <Segmented label={t("memory.scopeFilter")} value={scope} onChange={onScope} size="sm" items={SCOPES.map((s) => ({ key: s, label: s === "all" ? t("memory.allScopes") : tx(`memory.scopes.${s}`) }))} className="max-md:flex-nowrap max-md:overflow-x-auto max-md:[&>button]:shrink-0 max-md:[&>button]:whitespace-nowrap" />
      </div>
      {!actor.permissions.includes("master:write") && actor.ready && <p className="m-0 text-[12.5px] text-ink-4">{t("memory.readOnly")}</p>}
      {list.query.isLoading ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-28 rounded-card" />
          ))}
        </div>
      ) : list.query.error ? (
        <ErrorPanel error={list.query.error} onRetry={() => list.query.refetch()} />
      ) : !groups.length ? (
        <EmptyState title={t("memory.empty")} drawing="inbox">
          {t("memory.emptyHint")}
        </EmptyState>
      ) : (
        groups.map((g) => (
          <section key={`${g.scope}:${g.key}`} aria-label={g.label ?? tx(`memory.scopes.${g.scope}`)} className="rounded-card border border-hairline bg-panel shadow-raise">
            <header className="flex flex-wrap items-center gap-2 border-b border-hairline px-4 py-2.5">
              <Chip>{tx(`memory.scopes.${g.scope}`)}</Chip>
              <h2 className="m-0 text-[13.5px] font-semibold">{g.label ?? tx(`memory.scopes.${g.scope}`)}</h2>
              {g.waiting > 0 && <span className="ms-auto text-[12px] font-medium text-warn-ink">{t("memory.waiting", { count: g.waiting })}</span>}
            </header>
            <ul className="m-0 list-none divide-y divide-hairline p-0">
              {g.items.map((m) => (
                <FactRow key={m.id} m={m} all={known} permissions={actor.permissions} />
              ))}
            </ul>
          </section>
        ))
      )}
      {list.hasMore && (
        <Button variant="ghost" onClick={() => list.loadMore()} loading={list.isLoadingMore} className="self-center">
          {t("common.loadMore")}
        </Button>
      )}
    </div>
  );
}
