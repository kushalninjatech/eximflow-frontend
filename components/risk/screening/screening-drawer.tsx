"use client";

// SCR-01 Screening detail: the run's context and one card per potential match, where an owner or finance person
// clears or confirms it with a reason. Deterministic matching only; nothing here is decided by AI.
import { useMemo, useState, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Button, Callout, Drawer, Flag, KeyValueList, PartyChip, Pill, RefChip, Skeleton, SkeletonText, Tag, useToast } from "@/components/ui";
import { IconCheckCircle, IconExternal, IconRefresh, IconXCircle } from "@/components/ui/icons";
import { ErrorPanel, usePhone, StatusText } from "@/components/patterns";
import { useT } from "@/lib/i18n";
import { usePermission } from "@/lib/permissions";
import { formatDate, formatDateTime } from "@/lib/format";
import { isApiError, isConflictError } from "@/lib/api/core/errors";
import { useDecideMatch, useRunScreening, useScreening, type MatchDecision, type ScreeningListCode, type ScreeningMatch } from "@/lib/api/risk";
import { DECISION_REASON_MIN, matchTone, normaliseName, scorePercent, screeningTone, sortMatches } from "@/lib/api/risk/logic";
import { ReasonDialog, useRiskCan } from "../kit";
import { contextHref } from "./screen-party-dialog";

/** Words of `name` whose normalised form appears in `other`: those are what made it a match. */
function Highlighted({ name, other }: { name: string; other: string }) {
  const shared = useMemo(() => new Set(normaliseName(other).tokens), [other]);
  const parts = name.split(/(\s+)/);
  return (
    <span dir="auto">
      {parts.map((w, i) => {
        const tok = normaliseName(w).tokens[0];
        return tok && shared.has(tok) ? (
          <mark key={i} className="rounded-[3px] bg-warn-tint px-0.5 text-ink">
            {w}
          </mark>
        ) : (
          <span key={i}>{w}</span>
        );
      })}
    </span>
  );
}

function MatchCard({
  m,
  canDecide,
  active,
  onFocus,
  onDecide,
}: {
  m: ScreeningMatch;
  canDecide: boolean;
  active: boolean;
  onFocus: () => void;
  onDecide: (d: MatchDecision) => void;
}) {
  const t = useT("risk");
  const pending = m.status === "pending";
  const tone = matchTone(m);
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (!pending || !canDecide || e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "c" || e.key === "C") {
      e.preventDefault();
      onDecide("cleared");
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      onDecide("confirmed");
    }
  };
  return (
    <article
      tabIndex={0}
      onFocus={onFocus}
      onKeyDown={onKey}
      aria-label={t("screening.matchLabel", { name: m.entry.matched_name, score: scorePercent(m.score) })}
      aria-keyshortcuts={pending && canDecide ? "C F" : undefined}
      data-match={m.id}
      className={cn(
        "flex flex-col gap-3 rounded-card border bg-panel p-4 shadow-raise outline-none transition-shadow duration-150 focus-visible:ring-2 focus-visible:ring-action/50",
        pending ? (tone === "block" ? "border-block-line" : "border-warn-line") : "border-hairline",
        active && pending && "ring-2 ring-action/30",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={tone}>{t(`screening.matchType.${m.match_type}`)}</Pill>
        <span className="tabular text-[13px] font-medium text-ink-2">{t("screening.score", { score: scorePercent(m.score) })}</span>
        <span className="ms-auto">
          <StatusText tone={m.status === "pending" ? (tone === "block" ? "block" : "warn") : m.status === "cleared" ? "ok" : "block"}>{t(`screening.matchStatus.${m.status}`)}</StatusText>
        </span>
      </div>
      <div className="grid gap-2 rounded-control bg-subtle p-3 sm:grid-cols-2 sm:gap-4">
        <div className="min-w-0">
          <div className="text-[11.5px] font-medium text-ink-4">{t("screening.compare.ours")}</div>
          <div className="mt-0.5 break-words text-[14px] font-medium text-ink">
            <Highlighted name={m.name_screened} other={m.entry.matched_name} />
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[11.5px] font-medium text-ink-4">{t(`screening.nameKind.${m.entry.name_kind}`)}</div>
          <div className={cn("mt-0.5 break-words text-[14px] font-medium text-ink", m.entry.name_kind === "original_script" && "text-[15px]")}>
            <Highlighted name={m.entry.matched_name} other={m.name_screened} />
          </div>
          {m.entry.matched_name !== m.entry.primary_name && (
            <div className="mt-0.5 text-[12px] text-ink-4" dir="auto">
              {t("screening.listedAs", { name: m.entry.primary_name })}
            </div>
          )}
        </div>
      </div>
      <KeyValueList
        items={[
          { key: "list", label: t("screening.col.list"), value: t("screening.listVersion", { list: t(`screening.listShort.${m.entry.list_code as ScreeningListCode}`), version: m.entry.list_version_label }) },
          { key: "type", label: t("screening.entityTypeLabel"), value: t(`screening.entityType.${m.entry.entity_type}`) },
          { key: "programmes", label: t("screening.programmes"), value: m.entry.programmes.length ? m.entry.programmes.join(", ") : null },
          {
            key: "countries",
            label: t("screening.countries"),
            value: m.entry.countries.length ? (
              <span className="flex flex-wrap gap-2">
                {m.entry.countries.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1">
                    <Flag country={c} size={14} />
                    <span className="mono text-[12px]">{c}</span>
                  </span>
                ))}
              </span>
            ) : null,
          },
          { key: "listed", label: t("screening.listedOn"), value: m.entry.listed_on ? formatDate(m.entry.listed_on, { day: "numeric", month: "short", year: "numeric" }) : null },
          { key: "remarks", label: t("screening.remarks"), value: m.entry.remarks, wide: true },
        ]}
      />
      {m.entry.source_url && (
        <a href={m.entry.source_url} target="_blank" rel="noreferrer" className="hit-y inline-flex w-fit items-center gap-1 text-[13px] text-action hover:underline">
          {t("screening.actions.viewEntry")} <IconExternal size={13} />
        </a>
      )}
      {pending ? (
        canDecide ? (
          <div className="flex flex-wrap items-center gap-2 border-t border-hairline pt-3 max-md:hidden">
            <Button size="sm" icon={<IconCheckCircle size={14} />} onClick={() => onDecide("cleared")} aria-keyshortcuts="C">
              {t("screening.actions.clear")}
            </Button>
            <Button size="sm" variant="danger" icon={<IconXCircle size={14} />} onClick={() => onDecide("confirmed")} aria-keyshortcuts="F">
              {t("screening.actions.confirm")}
            </Button>
            <span className="ms-auto text-[12px] text-ink-4">{t("screening.keysHint")}</span>
          </div>
        ) : (
          <p className="m-0 border-t border-hairline pt-3 text-[12.5px] text-ink-4">{t("screening.noPermission")}</p>
        )
      ) : (
        <div className="border-t border-hairline pt-3 text-[13px]">
          <div className="text-ink-3">
            {t("screening.decidedBy", { status: t(`screening.matchStatus.${m.status}`), name: m.decided_by_name ?? t("screening.system"), when: m.decided_at ? formatDateTime(m.decided_at) : "" })}
          </div>
          {m.reason && <p className="m-0 mt-1 text-ink-2">“{m.reason}”</p>}
        </div>
      )}
    </article>
  );
}

export function ScreeningDrawer({ id, onClose, onOpen }: { id: string | null; onClose: () => void; onOpen: (id: string) => void }) {
  const t = useT("risk");
  const toast = useToast();
  const q = useScreening(id);
  const decide = useDecideMatch(id ?? "");
  const rerun = useRunScreening();
  const canDecide = useRiskCan("screening:decide");
  const canScreen = usePermission("master:write");
  const [deciding, setDeciding] = useState<{ match: ScreeningMatch; decision: MatchDecision } | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const phone = usePhone();
  const s = q.data;
  const matches = useMemo(() => sortMatches(s?.matches ?? []), [s?.matches]);
  const pending = matches.filter((m) => m.status === "pending");
  const active = pending.find((m) => m.id === activeId) ?? pending[0] ?? null;

  const confirm = async (reason: string) => {
    if (!deciding) return;
    try {
      await decide.mutateAsync({ matchId: deciding.match.id, body: { decision: deciding.decision, reason }, version: deciding.match.version });
      toast(deciding.decision === "cleared" ? t("screening.decide.clearedToast", { party: s?.party_name ?? "" }) : t("screening.decide.confirmedToast", { party: s?.party_name ?? "" }), { tone: deciding.decision === "cleared" ? "ok" : "warn" });
    } catch (err) {
      if (isConflictError(err) || (isApiError(err) && err.code === "already_decided")) {
        toast(t("screening.issues.already_decided"), { tone: "warn" });
        void q.refetch();
        return;
      }
      throw err;
    }
  };

  const rescreen = async () => {
    if (!s) return;
    const r = await rerun.mutateAsync({ partyId: s.party_id }).catch(() => null);
    if (r) {
      toast(r.status === "clear" ? t("screening.screenDialog.clearToast", { party: r.party_name }) : t("screening.screenDialog.matchToast", { party: r.party_name, count: r.pending_count }), { tone: r.status === "clear" ? "ok" : "warn" });
      onOpen(r.id);
    }
  };

  let body: ReactNode;
  if (q.isLoading)
    body = (
      <div className="flex flex-col gap-4 p-5">
        <Skeleton className="h-20" rounded="card" />
        <Skeleton className="h-64" rounded="card" />
        <SkeletonText lines={3} />
      </div>
    );
  else if (q.error || !s)
    body = (
      <div className="p-5">
        <ErrorPanel error={q.error} onRetry={() => q.refetch()} />
      </div>
    );
  else
    body = (
      <div className="flex flex-col gap-4 p-5">
        {s.pending_count > 0 && (
          <Callout tone="warn" title={t("screening.hold.title")}>
            {t("screening.hold.body", { party: s.party_name })}
          </Callout>
        )}
        <KeyValueList
          items={[
            { key: "party", label: t("screening.col.party"), value: <PartyChip name={s.party_name} country={s.party_country} href={`/parties/${s.party_id}`} />, wide: true },
            {
              key: "trigger",
              label: t("screening.col.trigger"),
              value: (
                <span className="flex flex-wrap items-center gap-2">
                  {t(`screening.trigger.${s.trigger}`)}
                  {s.context && <RefChip value={s.context.ref} href={contextHref(s.context)} size="sm" />}
                </span>
              ),
            },
            { key: "when", label: t("screening.col.when"), value: formatDateTime(s.screened_at, { year: true }) },
            { key: "by", label: t("screening.col.by"), value: s.screened_by_name ?? t("screening.system") },
            { key: "result", label: t("screening.col.result"), value: <StatusText tone={screeningTone(s, s.matches)}>{t(`screening.status.${s.status}`)}</StatusText> },
            { key: "names", label: t("screening.namesScreened"), value: <span dir="auto">{s.names_screened.join(" · ")}</span>, wide: true },
            {
              key: "lists",
              label: t("screening.col.lists"),
              wide: true,
              value: (
                <span className="flex flex-wrap gap-1.5">
                  {s.lists.map((l) => (
                    <Tag key={l.code}>
                      {t(`screening.listShort.${l.code as ScreeningListCode}`)} <span className="mono text-ink-4">{l.version_label}</span>
                    </Tag>
                  ))}
                </span>
              ),
            },
          ]}
        />
        <section aria-label={t("screening.matchesTitle")} className="flex flex-col gap-3">
          <h3 className="m-0 text-[13px] font-semibold text-ink">{matches.length ? t("screening.matchesCount", { count: matches.length }) : t("screening.noMatchesLong")}</h3>
          {matches.map((m) => (
            <MatchCard key={m.id} m={m} canDecide={canDecide} active={active?.id === m.id} onFocus={() => setActiveId(m.id)} onDecide={(d) => setDeciding({ match: m, decision: d })} />
          ))}
        </section>
      </div>
    );

  return (
    <>
      <Drawer
        open={!!id}
        onClose={onClose}
        size="md"
        title={s ? <span dir="auto">{s.party_name}</span> : t("screening.drawerTitle")}
        description={s ? t("screening.drawerSubtitle", { when: formatDateTime(s.screened_at) }) : undefined}
        actions={
          canScreen && s ? (
            <Button size="sm" variant="ghost" icon={<IconRefresh size={14} />} loading={rerun.isPending} onClick={rescreen}>
              {t("screening.actions.screenNow")}
            </Button>
          ) : undefined
        }
        footer={
          phone && canDecide && active ? (
            <div className="flex w-full flex-col gap-2">
              <span className="truncate text-[12px] text-ink-4" dir="auto">
                {t("screening.decidingFor", { name: active.entry.matched_name })}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <Button size="lg" onClick={() => setDeciding({ match: active, decision: "cleared" })}>
                  {t("screening.actions.clear")}
                </Button>
                <Button size="lg" variant="danger" onClick={() => setDeciding({ match: active, decision: "confirmed" })}>
                  {t("screening.actions.confirm")}
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {body}
        {/* Inside the drawer's content so Radix's modal layer doesn't hide it from clicks and screen readers. */}
        <ReasonDialog
          open={!!deciding}
          onClose={() => setDeciding(null)}
          title={deciding?.decision === "confirmed" ? t("screening.decide.confirmTitle") : t("screening.decide.clearTitle")}
          description={deciding?.decision === "confirmed" ? t("screening.decide.confirmHelp") : t("screening.decide.clearHelp")}
          label={t("screening.decide.reasonLabel")}
          help={t("screening.decide.reasonHelp")}
          min={DECISION_REASON_MIN}
          tone={deciding?.decision === "confirmed" ? "danger" : "default"}
          confirmLabel={deciding?.decision === "confirmed" ? t("screening.actions.confirm") : t("screening.actions.clear")}
          onConfirm={confirm}
        >
          {deciding && (
            <div className="rounded-control bg-subtle px-3 py-2 text-[13px]">
              <span className="text-ink-4">{t("screening.compare.ours")}:</span> <span dir="auto">{deciding.match.name_screened}</span>
              <br />
              <span className="text-ink-4">{t(`screening.nameKind.${deciding.match.entry.name_kind}`)}:</span> <span dir="auto">{deciding.match.entry.matched_name}</span>
            </div>
          )}
        </ReasonDialog>
      </Drawer>
    </>
  );
}
