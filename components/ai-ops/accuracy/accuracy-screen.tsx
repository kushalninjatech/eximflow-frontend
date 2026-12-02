"use client";

// AI-12 Accuracy and shadow mode — per job: the measured rate with its interval, precision on blocking findings, how AI
// compared with what staff did, critical errors and disagreements to review. Owners promote from here (plan §6.7).
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { getApiMode } from "@/lib/api/core/config";
import { useAiEnabled } from "@/lib/api/me";
import { useAccuracy, useReviewSample, useShadowSamples, type JobAccuracy, type JobKey, type ShadowSample, type ShadowVerdict } from "@/lib/api/autonomy";
import { isAutomationKey } from "@/lib/api/automations";
import { formatDate, formatRelative } from "@/lib/format";
import { useNow } from "@/lib/use-now";
import { cn } from "@/lib/cn";
import { useErrorText } from "@/lib/i18n/errors";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { subjectHref } from "@/components/shell/subject-links";
import { ErrorPanel } from "@/components/patterns";
import { AiMark } from "@/components/ai";
import { Button, Drawer, TextInput, useToast } from "@/components/ui";
import { IconAlert, IconCheck, IconChevronRight } from "@/components/ui/icons";
import { AiOffState } from "../ai-off";
import { ReadinessDrawer } from "../automations/readiness";
import { ModeChip } from "../desks/parts";
import { jobLabel } from "../activity/runs-screen";
import { Chip, RateText, isOwnerOrAdmin, useActor, useAiT } from "../shared";

const VERDICTS: ShadowVerdict[] = ["match", "partial", "miss", "false_positive", "no_human_action"];
const VERDICT_BAR: Record<ShadowVerdict, string> = { match: "bg-ok", partial: "bg-action", miss: "bg-block", false_positive: "bg-warn", no_human_action: "bg-ink-6" };

function VerdictBar({ verdicts }: { verdicts: JobAccuracy["verdicts"] }) {
  const { t, tx } = useAiT();
  const total = VERDICTS.reduce((s, v) => s + (verdicts[v] ?? 0), 0);
  if (!total) return <span className="text-[12px] text-ink-4">{t("accuracy.noComparisons")}</span>;
  return (
    <div>
      <div className="flex h-2 w-full overflow-hidden rounded-full bg-subtle" role="img" aria-label={VERDICTS.filter((v) => verdicts[v]).map((v) => `${tx(`accuracy.verdicts.${v}`)} ${verdicts[v]}`).join(", ")}>
        {VERDICTS.map((v) => (verdicts[v] ? <span key={v} className={cn("h-full", VERDICT_BAR[v])} style={{ width: `${((verdicts[v] ?? 0) / total) * 100}%` }} /> : null))}
      </div>
      <ul className="m-0 mt-1.5 flex list-none flex-wrap gap-x-3 gap-y-0.5 p-0 text-[11.5px] text-ink-4">
        {VERDICTS.filter((v) => verdicts[v]).map((v) => (
          <li key={v} className="inline-flex items-center gap-1">
            <span aria-hidden="true" className={cn("size-1.5 rounded-full", VERDICT_BAR[v])} />
            {tx(`accuracy.verdicts.${v}`)} <span className="tabular-nums text-ink-3">{verdicts[v]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Trend({ points, label }: { points: JobAccuracy["trend"]; label: string }) {
  const vals = points.map((p) => (p.value === null ? null : Number(p.value)));
  const known = vals.filter((v): v is number => v !== null);
  if (known.length < 2) return null;
  const min = Math.min(...known, 0.8);
  const max = Math.max(...known, 1);
  const w = 120;
  const h = 32;
  const step = w / Math.max(1, vals.length - 1);
  const d = vals
    .map((v, i) => (v === null ? null : `${i * step},${h - 2 - ((v - min) / (max - min || 1)) * (h - 4)}`))
    .filter(Boolean)
    .join(" ");
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className="shrink-0 overflow-visible">
      <polyline points={d} fill="none" stroke="var(--color-action)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function JobRow({ j, onOpen, selected }: { j: JobAccuracy; onOpen: () => void; selected: boolean }) {
  const { t, tx } = useAiT();
  const now = useNow(60_000);
  const headline = j.metrics.approve_as_is ?? j.metrics.shadow_match ?? j.metrics.field_accuracy ?? null;
  const headlineKey = j.metrics.approve_as_is ? "approve_as_is" : j.metrics.shadow_match ? "shadow_match" : "field_accuracy";
  return (
    <li className={cn("grid gap-x-5 gap-y-3 px-4 py-4 md:grid-cols-2 wide:grid-cols-[minmax(200px,1.1fr)_minmax(180px,1fr)_minmax(220px,1.3fr)_auto]", selected && "bg-action-tint/40")} data-job={j.job}>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="m-0 text-[14px] font-semibold text-ink">{jobLabel(tx, j.job)}</h3>
          <ModeChip mode={j.mode} />
        </div>
        {j.mode === "shadow" && j.shadow_started_at && (
          <p className="m-0 mt-1 text-[12px] text-ink-4">{t("accuracy.shadowWindow", { start: formatDate(j.shadow_started_at), end: j.shadow_ends_at ? formatDate(j.shadow_ends_at) : "—" })}</p>
        )}
        {j.critical_errors > 0 ? (
          <p className="m-0 mt-1 inline-flex items-center gap-1 text-[12px] font-medium text-block-ink">
            <IconAlert size={11} />
            {t("accuracy.critical", { count: j.critical_errors })}
            {j.last_critical_at && <span className="font-normal text-ink-4"> · {formatRelative(j.last_critical_at, now)}</span>}
          </p>
        ) : (
          <p className="m-0 mt-1 text-[12px] text-ink-4">{t("accuracy.noCritical")}</p>
        )}
      </div>
      <div className="min-w-0">
        <div className="text-[11.5px] text-ink-4">{tx(`accuracy.metrics.${headlineKey}`)}</div>
        <RateText rate={headline} className="text-[15px]" />
        {j.metrics.precision_blocking && (
          <div className="mt-1.5">
            <div className="text-[11.5px] text-ink-4">{t("accuracy.metrics.precision_blocking")}</div>
            <RateText rate={j.metrics.precision_blocking} />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <div className="mb-1.5 text-[11.5px] text-ink-4">{t("accuracy.compared")}</div>
        <VerdictBar verdicts={j.verdicts} />
      </div>
      <div className="flex items-center gap-3 md:justify-end md:self-end wide:flex-col wide:items-end wide:self-auto">
        <Trend points={j.trend} label={t("accuracy.trend")} />
        <Button size="sm" variant="secondary" onClick={onOpen} iconEnd={<IconChevronRight size={11} className="rtl:-scale-x-100" />} className="max-md:h-11 pointer-coarse:h-11">
          {t("accuracy.disagreements")}
        </Button>
      </div>
    </li>
  );
}

function SampleCard({ s, canReview }: { s: ShadowSample; canReview: boolean }) {
  const { t, tx } = useAiT();
  const review = useReviewSample();
  const toast = useToast();
  const errorText = useErrorText();
  const now = useNow(60_000);
  const [note, setNote] = useState("");
  const href = subjectHref(s.subject_type, s.subject_id);
  return (
    <li className="flex flex-col gap-3 rounded-card border border-hairline bg-panel p-4" data-sample={s.id}>
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-4">
        <Chip tone={s.verdict === "miss" ? "block" : s.verdict === "partial" ? "info" : "warn"}>{tx(`accuracy.verdicts.${s.verdict}`)}</Chip>
        {s.critical_error && <Chip tone="block" icon={<IconAlert size={10} />}>{t("accuracy.criticalBadge")}</Chip>}
        {s.subject_ref && (href ? <Link href={href} className="mono">{s.subject_ref}</Link> : <span className="mono">{s.subject_ref}</span>)}
        <span className="ms-auto">{formatRelative(s.at, now)}</span>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-control border border-transparent px-3 py-2 ring-ai">
          <div className="mb-0.5 inline-flex items-center gap-1 text-[11.5px] font-medium text-ink-4">
            <AiMark size={10} />
            {t("accuracy.aiWould")}
          </div>
          <p className="m-0 text-[13px] text-ink">{s.ai_would}</p>
        </div>
        <div className="rounded-control border border-hairline bg-subtle px-3 py-2">
          <div className="mb-0.5 text-[11.5px] font-medium text-ink-4">{t("accuracy.personDid")}</div>
          <p className="m-0 text-[13px] text-ink">{s.person_did ?? t("accuracy.nothing")}</p>
        </div>
      </div>
      {s.field_scores.length > 0 && (
        <div className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-action" tabIndex={0} role="region" aria-label={t("accuracy.fieldsCompared")}>
          <table className="w-full border-collapse text-[12.5px]">
            <thead className="text-[11px] text-ink-4">
              <tr>
                <th scope="col" className="py-1 pe-3 text-start font-medium">{t("accuracy.field")}</th>
                <th scope="col" className="py-1 pe-3 text-start font-medium">{t("accuracy.aiValue")}</th>
                <th scope="col" className="py-1 pe-3 text-start font-medium">{t("accuracy.personValue")}</th>
              </tr>
            </thead>
            <tbody>
              {s.field_scores.map((f) => (
                <tr key={f.field} className="border-t border-hairline">
                  <th scope="row" className="py-1.5 pe-3 text-start font-medium text-ink-3">{f.field}</th>
                  <td className={cn("py-1.5 pe-3", f.match ? "text-ink-2" : "text-block-ink")}>{f.ai ?? "—"}</td>
                  <td className="py-1.5 pe-3 text-ink-2">{f.person ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.reviewed ? (
        <p className="m-0 inline-flex items-center gap-1.5 text-[12.5px] text-ok-ink">
          <IconCheck size={12} />
          {t("accuracy.reviewed")}
          {s.review_note && <span className="text-ink-3">· {s.review_note}</span>}
        </p>
      ) : canReview ? (
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            review.mutate({ id: s.id, note: note.trim() || null }, { onSuccess: () => toast(t("accuracy.reviewedToast"), { tone: "ok" }), onError: (err) => toast(errorText(err), { tone: "block" }) });
          }}
        >
          <TextInput label={t("accuracy.reviewNote")} value={note} onChange={setNote} maxLength={1000} className="min-w-0 flex-1" />
          <Button type="submit" size="md" variant="secondary" loading={review.isPending} className="max-md:h-11 pointer-coarse:h-11">
            {t("accuracy.markReviewed")}
          </Button>
        </form>
      ) : null}
      {s.ai_run_id && (
        <Link href={`/ai/activity/${s.ai_run_id}`} className="hit text-[12px]">
          {t("desks.openRun")}
        </Link>
      )}
    </li>
  );
}

function Samples({ job, canReview, onChangeLevel }: { job: JobKey; canReview: boolean; onChangeLevel: (() => void) | null }) {
  const { t } = useAiT();
  const samples = useShadowSamples(job, { verdict: "disagreements" });
  return (
    <div className="flex flex-col gap-3">
      {onChangeLevel && (
        <div className="flex flex-wrap items-center gap-2 rounded-control border border-hairline bg-subtle px-3 py-2.5 text-[12.5px] text-ink-3">
          <span className="min-w-0 flex-1">{t("accuracy.promoteHint")}</span>
          <Button size="sm" variant="secondary" onClick={onChangeLevel}>
            {t("accuracy.promote")}
          </Button>
        </div>
      )}
      {samples.query.isLoading ? (
        <div className="skeleton h-40 rounded-card" aria-hidden="true" />
      ) : samples.query.error ? (
        <ErrorPanel error={samples.query.error} onRetry={() => samples.query.refetch()} compact />
      ) : !samples.items.length ? (
        <p className="m-0 py-6 text-center text-[13px] text-ink-4">{t("accuracy.noDisagreements")}</p>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {samples.items.map((s) => (
            <SampleCard key={s.id} s={s} canReview={canReview} />
          ))}
        </ul>
      )}
      {samples.hasMore && (
        <Button variant="ghost" onClick={() => samples.loadMore()} loading={samples.isLoadingMore}>
          {t("common.loadMore")}
        </Button>
      )}
    </div>
  );
}

export function AccuracyScreen() {
  const { t, tx } = useAiT();
  const ai = useAiEnabled();
  const actor = useActor();
  const acc = useAccuracy(ai.enabled);
  const params = useSearchParams();
  const router = useRouter();
  const job = (params.get("job") as JobKey | null) ?? null;
  const [readiness, setReadiness] = useState<JobKey | null>(null);
  const canManage = isOwnerOrAdmin(actor.role) && actor.permissions.includes("automations:manage");
  const open = (j: JobKey | null) => router.replace(j ? `/ai/accuracy?job=${j}` : "/ai/accuracy", { scroll: false });

  if (!ai.loading && !ai.enabled)
    return (
      <div data-screen="AI-12">
        <PageHeader title={t("accuracy.title")} />
        <AiOffState feature={t("accuracy.title")} reason={ai.reason} />
      </div>
    );

  return (
    <div data-screen="AI-12">
      <PageHeader title={t("accuracy.title")} meta={acc.data ? t("accuracy.subtitle", { days: acc.data.window_days }) : undefined} />
      <PageBody>
        <p className="m-0 max-w-[820px] text-[13px] leading-5 text-ink-3">
          {t("accuracy.intro")} {getApiMode() === "mock" && <span className="font-medium text-ink-2">{t("accuracy.synthetic")}</span>}
        </p>
        <section aria-label={t("accuracy.jobs")} className="overflow-hidden rounded-card border border-hairline bg-panel shadow-raise">
          {acc.isLoading || (!acc.data && !acc.error) ? (
            <div className="flex flex-col gap-0" aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="border-b border-hairline p-4">
                  <div className="skeleton h-14 rounded" />
                </div>
              ))}
            </div>
          ) : acc.error ? (
            <ErrorPanel error={acc.error} onRetry={() => acc.refetch()} />
          ) : (
            <ul className="m-0 list-none divide-y divide-hairline p-0">
              {acc.data!.jobs.map((j) => (
                <JobRow key={j.job} j={j} selected={j.job === job} onOpen={() => open(j.job)} />
              ))}
            </ul>
          )}
        </section>
        <p className="m-0 text-[12px] text-ink-4">{t("accuracy.publishing")}</p>
      </PageBody>
      <Drawer open={!!job} onClose={() => open(null)} size="md" title={job ? t("accuracy.samplesTitle", { job: jobLabel(tx, job) }) : ""} description={t("accuracy.samplesHint")}>
        {job && <Samples job={job} canReview={canManage} onChangeLevel={canManage && isAutomationKey(job) ? () => setReadiness(job) : null} />}
      </Drawer>
      <ReadinessDrawer automation={readiness && isAutomationKey(readiness) ? readiness : null} onClose={() => setReadiness(null)} />
    </div>
  );
}
