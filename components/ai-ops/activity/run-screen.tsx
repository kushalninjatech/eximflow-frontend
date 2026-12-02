"use client";

// AI run detail — steps as a waterfall, tools used, evidence, model calls with timings and cost, provenance (plan §6.6).
// Never raw prompts.
import Link from "next/link";
import { isApiError } from "@/lib/api/core/errors";
import { useAiEnabled } from "@/lib/api/me";
import { timeline, useAiRun, type RunStep } from "@/lib/api/ai-runs";
import { ratioToPercent } from "@/lib/api/autonomy/logic/decimal";
import { formatDateTime, formatNumber } from "@/lib/format";
import { cn } from "@/lib/cn";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { subjectHref } from "@/components/shell/subject-links";
import { ErrorPanel, RecordPageSkeleton } from "@/components/patterns";
import { EvidenceLink } from "@/components/ai";
import { ButtonLink, RefChip } from "@/components/ui";
import { IconAlert, IconCheckCircle, IconXCircle } from "@/components/ui/icons";
import { AiOffState } from "../ai-off";
import { Chip, Kpi, Panel, isOwnerOrAdmin, useActor, useAiT, useDeskName, useMs, usd } from "../shared";
import { OutcomeChip, jobLabel } from "./runs-screen";

const STEP_BAR: Record<RunStep["status"], string> = { ok: "bg-action", warning: "bg-warn", failed: "bg-block", skipped: "bg-ink-6" };

function StepIcon({ s }: { s: RunStep["status"] }) {
  if (s === "failed") return <IconXCircle size={13} className="text-block-ink" />;
  if (s === "warning") return <IconAlert size={13} className="text-warn-ink" />;
  if (s === "skipped") return <span className="size-[13px] rounded-full border border-ink-6" />;
  return <IconCheckCircle size={13} className="text-ok-ink" />;
}

export function RunScreen({ id }: { id: string }) {
  const { t, tx } = useAiT();
  const ai = useAiEnabled();
  const actor = useActor();
  const deskName = useDeskName();
  const run = useAiRun(id);
  const ms = useMs();
  const r = run.data;
  useBreadcrumb(r ? jobLabel(tx, r.job) : null);
  if (!ai.loading && !ai.enabled)
    return (
      <div data-screen="AI-RUN-D">
        <PageHeader title={t("runs.detail")} />
        <AiOffState feature={t("runs.title")} reason={ai.reason} />
      </div>
    );
  if (run.isLoading) return <RecordPageSkeleton />;
  if (!r)
    return (
      <div data-screen="AI-RUN-D">
        <PageHeader title={t("runs.detail")} />
        <PageBody>
          {isApiError(run.error, "not_found") ? (
            <div className="py-10 text-center">
              <p className="m-0 text-[15px] font-semibold">{t("runs.notFound")}</p>
              <ButtonLink href="/ai/activity" variant="secondary" className="mt-3">
                {t("runs.title")}
              </ButtonLink>
            </div>
          ) : (
            <ErrorPanel error={run.error} onRetry={() => run.refetch()} />
          )}
        </PageBody>
      </div>
    );

  const bars = timeline(r);
  const showCost = isOwnerOrAdmin(actor.role);
  const subject = r.subject ? subjectHref(r.subject.type, r.subject.id) : null;
  const conf = ratioToPercent(r.confidence);
  return (
    <div data-screen="AI-RUN-D">
      <PageHeader title={r.summary} crumbs={[{ label: t("runs.title"), href: "/ai/activity" }, { label: jobLabel(tx, r.job) }]} />
      <PageBody width="narrow">
        <section aria-label={t("runs.overview")} className="flex flex-wrap items-center gap-2">
          <OutcomeChip outcome={r.outcome} />
          <Chip tone={r.status === "failed" ? "block" : r.status === "deferred" || r.status === "needs_review" ? "warn" : r.status === "running" ? "info" : "neutral"}>{tx(`runs.statuses.${r.status}`)}</Chip>
          {r.mode === "shadow" && <Chip tone="ai">{tx("modes.shadow")}</Chip>}
          <span className="text-[12.5px] text-ink-4">
            {jobLabel(tx, r.job)}
            {r.desk && ` · ${deskName(r.desk)}`} · {formatDateTime(r.created_at)}
          </span>
          {r.subject && (subject ? <RefChip value={r.subject.ref} href={subject} size="sm" /> : <RefChip value={r.subject.ref} size="sm" />)}
          {r.approval_id && (
            <Link href={`/approvals?id=${r.approval_id}`} className="text-[12.5px] font-medium">
              {t("runs.openApproval")}
            </Link>
          )}
          {r.desk_case_id && (
            <Link href={`/ai/desks/cases/${r.desk_case_id}`} className="text-[12.5px] font-medium">
              {t("approvals.openPlan")}
            </Link>
          )}
        </section>
        {(r.reason || r.error) && (
          <p className={cn("m-0 rounded-control border px-3 py-2.5 text-[13px]", r.error ? "border-block-line bg-block-tint text-block-ink" : "border-line bg-subtle text-ink-2")}>{r.error ?? r.reason}</p>
        )}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label={t("runs.timing")} value={ms(r.latency_ms)} sub={t("runs.attempts", { count: r.attempts })} />
          <Kpi label={t("runs.cost")} value={showCost ? usd(r.cost_usd, 4) : "—"} sub={showCost ? undefined : t("runs.totals.costHidden")} />
          <Kpi label={t("runs.tokens")} value={formatNumber(r.input_tokens + r.output_tokens)} sub={t("runs.cached", { pct: r.input_tokens ? Math.round((r.cached_input_tokens / r.input_tokens) * 100) : 0 })} />
          <Kpi label={t("runs.confidence")} value={conf !== null ? `${conf}%` : "—"} sub={tx(`runs.tiers.${r.tier}`)} />
        </div>
        {r.output_summary && (
          <Panel title={t("runs.output")}>
            <p className="m-0 px-4 py-3 text-[13.5px] leading-5 text-ink-2">{r.output_summary}</p>
          </Panel>
        )}
        <Panel title={t("runs.steps")} count={r.steps.length}>
          <ol className="m-0 list-none divide-y divide-hairline p-0">
            {bars.map((b) => (
              <li key={b.step.id} className="grid gap-x-4 gap-y-1.5 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(160px,280px)]" data-step={b.step.kind}>
                <div className="min-w-0">
                  <div className="flex items-start gap-2">
                    <span className="mt-0.5 shrink-0">
                      <StepIcon s={b.step.status} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[13px] font-medium text-ink">{b.step.label}</span>
                        <span className="text-[11.5px] text-ink-4">{tx(`runs.stepKinds.${b.step.kind}`)}</span>
                        {b.step.tool && <span className="mono rounded-chip bg-subtle px-1.5 text-[11px] text-ink-3">{b.step.tool}</span>}
                      </div>
                      {b.step.detail && <p className="m-0 mt-0.5 text-[12.5px] text-ink-3">{b.step.detail}</p>}
                      {b.step.evidence.length > 0 && (
                        <div className="-mx-2 mt-1">
                          {b.step.evidence.map((e, i) => (
                            <EvidenceLink key={i} compact evidence={{ source_label: e.source_label, document_id: e.document_id ?? (e.message_id ? `msg_${e.message_id}` : undefined), page: e.page, quote: e.quote }} />
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2" aria-label={t("runs.stepTiming", { time: ms(b.durationMs) })}>
                  <div className="relative h-2 flex-1 rounded-full bg-subtle">
                    <span className={cn("absolute inset-y-0 rounded-full", STEP_BAR[b.step.status])} style={{ insetInlineStart: `${b.start * 100}%`, width: `${Math.max(1.5, b.width * 100)}%` }} />
                  </div>
                  <span className="w-16 shrink-0 text-end text-[11.5px] tabular-nums text-ink-4">{b.durationMs === null ? t("runs.statuses.running") : ms(b.durationMs)}</span>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
        <div className="grid items-start gap-5 md:grid-cols-2">
          <Panel title={t("runs.tools")} count={r.tools.length}>
            {r.tools.length ? (
              <ul className="m-0 flex list-none flex-wrap gap-1.5 p-4">
                {r.tools.map((x) => (
                  <li key={x.name} className="mono inline-flex h-7 items-center gap-1.5 rounded-chip border border-line bg-subtle px-2 text-[12px] text-ink-2">
                    {x.name}
                    <span className="text-ink-4">×{x.count}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="m-0 px-4 py-4 text-[13px] text-ink-4">{t("runs.noTools")}</p>
            )}
          </Panel>
          <Panel title={t("approvals.evidence")} count={r.evidence.length}>
            {r.evidence.length ? (
              <div className="px-2 py-2">
                {r.evidence.map((e, i) => (
                  <EvidenceLink key={i} evidence={{ source_label: e.source_label, document_id: e.document_id ?? (e.message_id ? `msg_${e.message_id}` : undefined), page: e.page, quote: e.quote }} />
                ))}
              </div>
            ) : (
              <p className="m-0 px-4 py-4 text-[13px] text-ink-4">{t("runs.noEvidence")}</p>
            )}
          </Panel>
        </div>
        <Panel title={t("runs.calls")} count={r.calls.length}>
          {r.calls.length ? (
            <div className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-action" tabIndex={0} role="region" aria-label={t("runs.calls")}>
              <table className="w-full min-w-[620px] border-collapse text-[12.5px]">
                <thead className="bg-subtle text-[11.5px] text-ink-4">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-start font-medium">{t("runs.model")}</th>
                    <th scope="col" className="px-3 py-2 text-start font-medium">{t("runs.purpose")}</th>
                    <th scope="col" className="px-3 py-2 text-start font-medium">{t("runs.callStatus")}</th>
                    <th scope="col" className="px-3 py-2 text-end font-medium">{t("runs.tokens")}</th>
                    {showCost && <th scope="col" className="px-3 py-2 text-end font-medium">{t("runs.cost")}</th>}
                    <th scope="col" className="px-4 py-2 text-end font-medium">{t("runs.latency")}</th>
                  </tr>
                </thead>
                <tbody>
                  {r.calls.map((c) => (
                    <tr key={c.id} className="border-t border-hairline">
                      <td className="px-4 py-2 align-top">
                        <span className="mono text-ink-2">{c.model}</span>
                        <span className="block text-[11.5px] text-ink-4">{c.provider}</span>
                        {c.error && <span className="block text-[11.5px] text-block-ink">{c.error}</span>}
                      </td>
                      <td className="px-3 py-2 align-top text-ink-3">{tx(`runs.purposes.${c.purpose}`)}</td>
                      <td className="px-3 py-2 align-top">
                        <Chip tone={c.status === "succeeded" ? "ok" : "block"} className="h-5">
                          {tx(`runs.callStatuses.${c.status}`)}
                        </Chip>
                      </td>
                      <td className="px-3 py-2 text-end align-top tabular-nums text-ink-3">
                        {formatNumber(c.input_tokens)} / {formatNumber(c.output_tokens)}
                      </td>
                      {showCost && <td className="px-3 py-2 text-end align-top tabular-nums text-ink-3">{usd(c.cost_usd, 4)}</td>}
                      <td className="px-4 py-2 text-end align-top tabular-nums text-ink-3">{ms(c.latency_ms)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="m-0 px-4 py-4 text-[13px] text-ink-4">{t("runs.noCalls")}</p>
          )}
        </Panel>
        <details className="rounded-card border border-hairline bg-panel px-4 py-3 text-[12.5px] shadow-raise">
          <summary className="flex cursor-pointer select-none items-center font-medium text-ink-3 pointer-coarse:min-h-11 max-md:min-h-11">{t("runs.provenance")}</summary>
          <dl className="m-0 mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
            <dt className="text-ink-4">{t("runs.model")}</dt>
            <dd className="m-0 mono">{r.model ? `${r.model} (${r.provider})` : "—"}</dd>
            <dt className="text-ink-4">{t("runs.prompt")}</dt>
            <dd className="m-0 mono">{`${r.prompt_id} · ${r.prompt_version}`}</dd>
            <dt className="text-ink-4">{t("runs.workflow")}</dt>
            <dd className="m-0 mono">{`${r.workflow} · ${r.task}`}</dd>
            <dt className="text-ink-4">{t("runs.runId")}</dt>
            <dd className="m-0 mono break-all">{r.id}</dd>
            <dt className="text-ink-4">{t("runs.traceId")}</dt>
            <dd className="m-0 mono break-all">{r.trace_id}</dd>
          </dl>
          <p className="m-0 mt-2 text-ink-4">{t("runs.noPrompts")}</p>
        </details>
      </PageBody>
    </div>
  );
}
