// AIA-05 Skill (versions, evals, activation)
"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import { formatDate, formatRelative } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { useErrorText } from "@/lib/i18n/errors";
import { isApiError, type ApiError } from "@/lib/api/core/errors";
import { usePermission } from "@/lib/permissions";
import { useAiFeature } from "@/lib/api/me";
import {
  activateBlocker,
  diffVersions,
  evalResultOf,
  rollbackTarget,
  useActivateVersion,
  useAddSkillVersion,
  useEvaluateVersion,
  useRollbackSkill,
  useSkill,
  versionGate,
  type SkillDetail,
  type SkillVersionRead,
} from "@/lib/api/ai-admin";
import { Button, ConfirmDialog, Drawer, Select, Skeleton, useToast } from "@/components/ui";
import { IconCheckCircle, IconChevronDown, IconPlay, IconPlus, IconUndo, IconXCircle } from "@/components/ui/icons";
import { ErrorPanel, StatusText } from "@/components/patterns";
import { PageBody, PageHeader } from "@/components/shell/panel";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { NotFoundState } from "@/components/shell/states";
import { SkillForm, validateSkill, type SkillFormValues } from "./skill-form";
import { GATE_TONE, serverFieldErrors } from "./skills-screen";

const BLOCKER_CODES = ["already_active", "eval_required", "eval_stale"] as const;

function VersionCard({ skill, v, canManage, evalsOn, defaultOpen }: { skill: SkillDetail; v: SkillVersionRead; canManage: boolean; evalsOn: boolean; defaultOpen: boolean }) {
  const t = useT("purser");
  const toast = useToast();
  const errorText = useErrorText();
  const evaluate = useEvaluateVersion(skill.id);
  const activate = useActivateVersion(skill.id);
  const [open, setOpen] = useState(defaultOpen);
  const [problem, setProblem] = useState<string | null>(null);
  const gate = versionGate(v);
  const result = evalResultOf(v);
  const blocker = activateBlocker(v);

  const fail = (e: unknown) => {
    const code = isApiError(e) ? (e as ApiError).code : undefined;
    setProblem(code && (BLOCKER_CODES as readonly string[]).includes(code) ? t(`skills.blocker.${code as (typeof BLOCKER_CODES)[number]}`) : errorText(e));
  };

  return (
    <li className={cn("rounded-card border bg-panel shadow-raise", v.status === "active" ? "border-ok-line" : "border-hairline")}>
      <div className="flex flex-wrap items-center gap-3 px-4 py-3.5 md:px-5">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-start">
          <IconChevronDown size={14} className={cn("shrink-0 text-ink-4 transition-transform", !open && "-rotate-90 rtl:rotate-90")} />
          <span className="mono text-[13px] font-semibold text-ink">v{v.version_no}</span>
          <StatusText tone={GATE_TONE[gate]}>{t(`skills.gate.${gate}`)}</StatusText>
          {result && <span className="text-[12px] tabular-nums text-ink-4 max-md:hidden">{t("skills.score", { score: Math.round(result.score * 100) })}</span>}
          <span className="ms-auto text-[12px] text-ink-4 max-md:hidden">{t("skills.createdOn", { date: formatDate(v.created_at) })}</span>
        </button>
        {canManage && v.status !== "active" && v.status !== "retired" && (
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              icon={<IconPlay size={12} />}
              disabled={!evalsOn}
              loading={evaluate.isPending}
              onClick={() => {
                setProblem(null);
                evaluate.mutate(v.version_no, {
                  onSuccess: (r) => toast(evalResultOf(r)?.passed ? t("skills.evalPassed", { version: v.version_no }) : t("skills.evalFailed", { version: v.version_no }), { tone: evalResultOf(r)?.passed ? "ok" : "warn" }),
                  onError: fail,
                });
              }}
            >
              {gate === "needs_eval" ? t("skills.runEvals") : t("skills.runAgain")}
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!!blocker}
              loading={activate.isPending}
              onClick={() => {
                setProblem(null);
                activate.mutate(v.version_no, { onSuccess: () => toast(t("skills.activated", { version: v.version_no }), { tone: "ok" }), onError: fail });
              }}
            >
              {t("skills.activate")}
            </Button>
          </div>
        )}
      </div>
      {(problem || (canManage && blocker && blocker !== "already_active" && v.status === "draft")) && (
        <p role={problem ? "alert" : undefined} className={cn("m-0 border-t border-line-soft px-5 py-2 text-[12.5px]", problem ? "text-block-ink" : "text-ink-4")}>
          {problem ?? t(`skills.blocker.${blocker!}`)}
        </p>
      )}
      {!evalsOn && canManage && v.status === "draft" && <p className="m-0 border-t border-line-soft px-5 py-2 text-[12.5px] text-ink-4">{t("skills.evalsOff")}</p>}
      {open && (
        <div className="flex flex-col gap-4 border-t border-line-soft px-4 py-4 motion-safe:animate-fade md:px-5">
          <div>
            <p className="m-0 mb-1.5 text-[12px] font-medium text-ink-4">{t("skills.form.prompt")}</p>
            <pre className="mono m-0 whitespace-pre-wrap break-words rounded-control bg-subtle px-3 py-2.5 text-[12.5px] leading-[19px] text-ink-2">{v.prompt_template}</pre>
          </div>
          <div>
            <p className="m-0 mb-1.5 text-[12px] font-medium text-ink-4">{t("skills.allowlist")}</p>
            <div className="flex flex-wrap gap-1.5">
              {v.tool_allowlist.map((x) => (
                <span key={x} className="mono rounded-chip bg-subtle px-1.5 py-0.5 text-[11.5px] text-ink-3">
                  {x}
                </span>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-[12.5px] text-ink-4">
            <span>
              {t("skills.suite")}: <span className="mono text-ink-3">{v.eval_suite_id}</span>
            </span>
            <span>{t("skills.exampleCount", { count: v.examples.length })}</span>
            {v.activated_at && <span>{t("skills.activatedOn", { date: formatRelative(v.activated_at) })}</span>}
            <span className="mono">#{v.content_hash.slice(0, 8)}</span>
          </div>
          {result ? (
            <div>
              <p className="m-0 mb-1.5 text-[12px] font-medium text-ink-4">
                {t("skills.cases")} · {t("skills.score", { score: Math.round(result.score * 100) })}
                {gate === "stale" && <span className="ms-2 text-warn-ink">{t("skills.blocker.eval_stale")}</span>}
              </p>
              <ul className="m-0 flex list-none flex-col divide-y divide-line-soft overflow-hidden rounded-control border border-line-soft p-0">
                {result.cases.map((c) => (
                  <li key={c.name} className={cn("flex items-start gap-2.5 px-3 py-2 text-[12.5px]", !c.passed && "bg-block-tint/60")}>
                    {c.passed ? <IconCheckCircle size={14} className="mt-px shrink-0 text-ok-ink" /> : <IconXCircle size={14} className="mt-px shrink-0 text-block-ink" />}
                    <span className="mono shrink-0 text-ink-2">{c.name}</span>
                    <span className={cn("min-w-0", c.passed ? "text-ink-4" : "text-block-ink")}>{c.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <p className="m-0 text-[12.5px] text-ink-4">{t("skills.notEvaluated")}</p>
          )}
        </div>
      )}
    </li>
  );
}

function Compare({ versions }: { versions: SkillVersionRead[] }) {
  const t = useT("purser");
  const sorted = [...versions].sort((a, b) => b.version_no - a.version_no);
  const [toNo, setTo] = useState(String(sorted[0]?.version_no ?? ""));
  const [fromNo, setFrom] = useState(String(sorted[1]?.version_no ?? ""));
  if (sorted.length < 2) return null;
  const from = sorted.find((v) => String(v.version_no) === fromNo);
  const to = sorted.find((v) => String(v.version_no) === toNo);
  const d = from && to ? diffVersions(from, to) : null;
  const opts = sorted.map((v) => ({ value: String(v.version_no), label: `v${v.version_no}` }));
  return (
    <section aria-labelledby="compare-title" className="rounded-panel border border-hairline bg-panel shadow-raise">
      <header className="flex flex-wrap items-end gap-3 border-b border-line-soft px-5 py-4">
        <h2 id="compare-title" className="m-0 me-auto text-[14.5px] font-semibold">
          {t("skills.compare")}
        </h2>
        <div className="w-28">
          <Select size="sm" label={t("skills.compareFrom")} value={fromNo} onChange={setFrom} options={opts} />
        </div>
        <div className="w-28">
          <Select size="sm" label={t("skills.compareTo")} value={toNo} onChange={setTo} options={opts} />
        </div>
      </header>
      {d && (
        <div className="flex flex-col gap-4 px-5 py-4">
          <pre className="mono m-0 overflow-x-auto rounded-control border border-line-soft text-[12.5px] leading-[20px]">
            {d.prompt.map((l, i) => (
              <div key={i} className={cn("whitespace-pre-wrap px-3", l.kind === "added" ? "bg-ok-tint text-ok-ink" : l.kind === "removed" ? "bg-block-tint text-block-ink line-through" : "text-ink-3")}>
                <span aria-hidden="true" className="me-2 select-none opacity-60">
                  {l.kind === "added" ? "+" : l.kind === "removed" ? "−" : " "}
                </span>
                {l.text || " "}
              </div>
            ))}
          </pre>
          <div className="flex flex-wrap gap-1.5 text-[12px]">
            {d.toolsAdded.map((x) => (
              <span key={`a${x}`} className="mono rounded-chip bg-ok-tint px-1.5 py-0.5 text-ok-ink">
                + {x}
              </span>
            ))}
            {d.toolsRemoved.map((x) => (
              <span key={`r${x}`} className="mono rounded-chip bg-block-tint px-1.5 py-0.5 text-block-ink">
                − {x}
              </span>
            ))}
            {!d.toolsAdded.length && !d.toolsRemoved.length && <span className="text-ink-4">{t("skills.sameTools")}</span>}
            {d.suiteChanged && <span className="text-warn-ink">· {t("skills.suiteChanged")}</span>}
            <span className="text-ink-4">· {t("skills.examplesChanged", { from: d.examples.from, to: d.examples.to })}</span>
          </div>
        </div>
      )}
    </section>
  );
}

export function SkillScreen({ id }: { id: string }) {
  const t = useT("purser");
  const toast = useToast();
  const errorText = useErrorText();
  const canManage = usePermission("automations:manage");
  const evals = useAiFeature("skills");
  const q = useSkill(id);
  const add = useAddSkillVersion(id);
  const rollback = useRollbackSkill(id);
  const [adding, setAdding] = useState(false);
  const [values, setValues] = useState<SkillFormValues | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmRollback, setConfirmRollback] = useState(false);
  const skill = q.data;
  useBreadcrumb(skill?.name ?? null);

  if (q.isLoading)
    return (
      <div className="flex flex-col gap-4 p-6" aria-hidden="true">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-24 rounded-panel" />
        <Skeleton className="h-16 rounded-card" />
        <Skeleton className="h-16 rounded-card" />
      </div>
    );
  if (q.error && isApiError(q.error, "not_found")) return <NotFoundState />;
  if (q.error || !skill) return <ErrorPanel error={q.error} onRetry={() => void q.refetch()} />;

  const versions = [...skill.versions].sort((a, b) => b.version_no - a.version_no);
  const active = versions.find((v) => v.id === skill.active_version_id);
  const back = rollbackTarget(skill);
  const newest = versions[0];

  const startAdd = () => {
    setValues({ name: skill.name, description: skill.description, version: { prompt_template: newest?.prompt_template ?? "", tool_allowlist: [...(newest?.tool_allowlist ?? [])], eval_suite_id: newest?.eval_suite_id ?? "purser.core.v1", examples: [...((newest?.examples ?? []) as { question: string; answer: string }[])] } });
    setErrors({});
    setAdding(true);
  };
  const submit = () => {
    if (!values) return;
    const e = validateSkill(values, false, t);
    setErrors(e);
    if (Object.keys(e).length) return;
    add.mutate(values.version, {
      onSuccess: (v) => {
        setAdding(false);
        toast(t("skills.versionAdded", { version: v.version_no }), { tone: "ok" });
      },
      onError: (err) => {
        const fe = serverFieldErrors(err, "");
        if (fe) setErrors(fe);
        else toast(errorText(err), { tone: "block" });
      },
    });
  };

  return (
    <div data-screen="AIA-05" className="flex flex-1 flex-col">
      <PageHeader
        title={skill.name}
        meta={active ? t("skills.activeVersion", { version: active.version_no }) : t("skills.noActive")}
        crumbs={[{ label: t("skills.title"), href: "/settings/ai/skills" }, { label: skill.name }]}
        actions={
          canManage ? (
            <>
              {back && (
                <Button variant="secondary" icon={<IconUndo size={14} />} onClick={() => setConfirmRollback(true)}>
                  {t("skills.rollback", { version: back.version_no })}
                </Button>
              )}
              <Button variant="primary" icon={<IconPlus size={14} />} onClick={startAdd}>
                {t("skills.addVersion")}
              </Button>
            </>
          ) : undefined
        }
      />
      <PageBody width="narrow" className="max-w-[1080px]">
        <p className="m-0 max-w-[720px] text-[13.5px] leading-[21px] text-ink-3">{skill.description}</p>
        <ul className="m-0 flex list-none flex-col gap-3 p-0">
          {versions.map((v, i) => (
            <VersionCard key={v.id} skill={skill} v={v} canManage={canManage} evalsOn={evals.enabled} defaultOpen={i === 0} />
          ))}
        </ul>
        <Compare versions={versions} />
      </PageBody>
      <Drawer
        open={adding}
        onClose={() => setAdding(false)}
        size="md"
        title={t("skills.addVersionTitle", { name: skill.name })}
        description={t("skills.addVersionHint")}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAdding(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="primary" onClick={submit} loading={add.isPending}>
              {t("skills.saveVersion")}
            </Button>
          </div>
        }
      >
        {values && (
          <form
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="p-5"
          >
            <SkillForm initial={values} withName={false} errors={errors} onChange={setValues} />
          </form>
        )}
      </Drawer>
      <ConfirmDialog
        open={confirmRollback}
        onClose={() => setConfirmRollback(false)}
        title={t("skills.rollbackTitle", { version: back?.version_no ?? 0 })}
        confirmLabel={t("skills.rollback", { version: back?.version_no ?? 0 })}
        busy={rollback.isPending}
        onConfirm={() =>
          rollback.mutateAsync().then(
            () => toast(t("skills.rolledBack", { version: back?.version_no ?? 0 }), { tone: "ok" }),
            (e) => toast(isApiError(e) && (e as ApiError).code === "no_previous" ? t("skills.noPrevious") : errorText(e), { tone: "block" }),
          )
        }
      >
        {t("skills.rollbackBody")}
      </ConfirmDialog>
    </div>
  );
}
