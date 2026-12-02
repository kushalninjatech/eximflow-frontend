"use client";

// ONB-01…07 Set up the workspace: a focus-layout wizard; the step is in the URL and each step is done when its data exists.
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { canFinish, CHECKLIST, currentStep, progressPct, STEPS, type OnboardingState, type StepKey } from "@/lib/api/onboarding";
import { useOnboarding, useUpdateOnboarding } from "@/lib/api/onboarding/hooks";
import { resetMockOnboardingToNew } from "@/lib/api/onboarding/mock";
import { useWorkspace } from "@/lib/api/workspace/hooks";
import { getApiMode } from "@/lib/api/core/config";
import { useErrorText } from "@/lib/i18n/errors";
import { useT } from "@/lib/i18n";
import { FocusBar } from "@/components/shell/focus-shell";
import { ErrorPanel, FormSkeleton } from "@/components/patterns";
import { Button, Callout } from "@/components/ui";
import { IconCheck, IconMinus, IconArrowRight } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { useRun, type Tx, StatusLabel } from "@/components/settings/kit";
import { BankStep, CompanyStep, ConnectStep, ImportStep, LanesStep, TeamStep } from "./steps";

type Step = StepKey | "ready";
const ORDER: Step[] = [...STEPS.map((s) => s.key), "ready"];

export function useOnbT() {
  const t = useT("onboarding");
  return { t, tx: t as unknown as Tx };
}

export function OnboardingScreen() {
  const { t, tx } = useOnbT();
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const ws = useWorkspace();
  const fresh = params.get("fresh") === "1";
  const [resetDone, setResetDone] = useState(false);
  if (fresh && !resetDone && getApiMode() === "mock") {
    // Demo: walk the wizard as a new workspace (progress only; data stays).
    resetMockOnboardingToNew();
    setResetDone(true);
  }
  const q = useOnboarding();
  const s = q.data;
  const stepParam = params.get("step") as Step | null;
  const step: Step = stepParam && ORDER.includes(stepParam) ? stepParam : s ? currentStep(s) : "company";
  const go = (next: Step) => {
    const sp = new URLSearchParams(params.toString());
    sp.set("step", next);
    sp.delete("fresh");
    router.push(`/onboarding?${sp}`, { scroll: false });
  };
  useEffect(() => {
    // Back from a provider's consent page or the import wizard: refresh what the steps derive from.
    const onFocus = () => client.invalidateQueries({ queryKey: ["onboarding"] });
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [client]);

  const idx = ORDER.indexOf(step);
  const def = STEPS.find((x) => x.key === step);
  return (
    <div data-screen={def?.id ?? "ONB-07"} className="flex min-h-dvh flex-col bg-canvas">
      <FocusBar title={t("title", { name: ws.data?.name ?? "" })} subtitle={t("subtitle")} doneHref="/" doneLabel={t("finishLater")} />
      {q.error ? (
        <div className="p-6">
          <ErrorPanel error={q.error} onRetry={() => q.refetch()} />
        </div>
      ) : !s ? (
        <div className="mx-auto w-full max-w-[880px] p-6">
          <FormSkeleton fields={8} />
        </div>
      ) : (
        <div className="mx-auto grid w-full max-w-[1240px] flex-1 gap-8 px-4 pb-32 pt-6 md:px-8 shell:grid-cols-[232px_minmax(0,1fr)] shell:pt-10">
          <StepRail state={s} step={step} onGo={go} />
          <main className="min-w-0">
            <div className="mb-5 shell:hidden">
              <div className="mb-1.5 flex items-baseline justify-between text-[12.5px] text-ink-3">
                <span>{t("stepOf", { n: Math.min(idx + 1, STEPS.length), total: STEPS.length })}</span>
                <span>{t("percent", { pct: progressPct(s) })}</span>
              </div>
              <div className="h-1 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-action transition-[width] duration-300" style={{ width: `${progressPct(s)}%` }} />
              </div>
            </div>
            <header className="mb-6">
              <div className="eyebrow text-ink-3">{def ? (def.optional ? t("optional") : t("required")) : t("lastStep")}</div>
              <h2 className="m-0 mt-1 text-[22px] font-semibold tracking-[-0.01em] text-ink md:text-[26px]">{tx(`steps.${step}.title`)}</h2>
              <p className="m-0 mt-1.5 max-w-[64ch] text-[14px] leading-[22px] text-ink-3">{tx(`steps.${step}.body`)}</p>
            </header>
            <div key={step} className="animate-up">
              {step === "company" && <CompanyStep />}
              {step === "bank" && <BankStep />}
              {step === "team" && <TeamStep />}
              {step === "import" && <ImportStep />}
              {step === "connect" && <ConnectStep />}
              {step === "lanes" && <LanesStep state={s} />}
              {step === "ready" && <Ready state={s} onGo={go} />}
            </div>
          </main>
          <Footer state={s} step={step} onGo={go} />
        </div>
      )}
    </div>
  );
}

function StepRail({ state, step, onGo }: { state: OnboardingState; step: Step; onGo: (s: Step) => void }) {
  const { t, tx } = useOnbT();
  return (
    <nav aria-label={t("stepsLabel")} className="sticky top-20 hidden self-start shell:block">
      <ol className="m-0 flex list-none flex-col gap-0.5 p-0">
        {ORDER.map((k, i) => {
          const status = k === "ready" ? (state.completed_at ? "done" : "todo") : state.steps[k].status;
          const active = k === step;
          return (
            <li key={k}>
              <button
                type="button"
                onClick={() => onGo(k)}
                aria-current={active ? "step" : undefined}
                className={cn("flex w-full items-center gap-3 rounded-control px-2.5 py-2 text-start text-[13.5px] transition-colors hover:bg-subtle pointer-coarse:min-h-11", active ? "bg-panel font-medium text-ink shadow-raise" : "text-ink-3")}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-[11.5px] font-semibold",
                    status === "done" ? "border-ok bg-ok text-on-status" : status === "skipped" ? "border-line bg-subtle text-ink-3" : active ? "border-action text-action" : "border-line text-ink-3",
                  )}
                  aria-hidden="true"
                >
                  {status === "done" ? <IconCheck size={12} /> : status === "skipped" ? <IconMinus size={12} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1 truncate">{tx(`steps.${k}.short`)}</span>
                <span className="sr-only">{tx(`status.${status}`)}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="m-0 mt-4 px-2.5 text-[12px] leading-[18px] text-ink-3">{t("help")}</p>
    </nav>
  );
}

function Footer({ state, step, onGo }: { state: OnboardingState; step: Step; onGo: (s: Step) => void }) {
  const { t, tx } = useOnbT();
  const update = useUpdateOnboarding();
  const run = useRun();
  const idx = ORDER.indexOf(step);
  const def = STEPS.find((x) => x.key === step);
  const next = ORDER[idx + 1];
  const status = def ? state.steps[def.key].status : null;
  if (step === "ready") return null;
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-panel/90 backdrop-blur-xl backdrop-saturate-150 pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex max-w-[1240px] items-center gap-2 px-4 py-3 md:px-8">
        {idx > 0 && (
          <Button variant="ghost" onClick={() => onGo(ORDER[idx - 1])}>
            {t("back")}
          </Button>
        )}
        <span className="flex-1" />
        {status === "done" && <StatusLabel tone="ok" className="max-sm:hidden">{t("stepDone")}</StatusLabel>}
        {def?.optional && status !== "done" && (
          <Button variant="secondary" loading={update.isPending} onClick={async () => (await run(() => update.mutateAsync({ current: state, patch: { step: def.key, status: "skipped" } }))) && onGo(next)}>
            {t("skip")}
          </Button>
        )}
        <Button variant="primary" iconEnd={<IconArrowRight size={13} className="rtl:-scale-x-100" />} disabled={!def?.optional && status !== "done"} onClick={() => onGo(next)} title={!def?.optional && status !== "done" ? tx(`steps.${step}.needed`) : undefined}>
          {t("continue")}
        </Button>
      </div>
    </div>
  );
}

function Ready({ state, onGo }: { state: OnboardingState; onGo: (s: Step) => void }) {
  const { t, tx } = useOnbT();
  const update = useUpdateOnboarding();
  const router = useRouter();
  const errorText = useErrorText();
  const [error, setError] = useState<string | null>(null);
  const finish = async () => {
    setError(null);
    try {
      if (!state.completed_at) await update.mutateAsync({ current: state, patch: { complete: true } });
      router.push("/");
    } catch (err) {
      setError(errorText(err));
    }
  };
  return (
    <div className="flex flex-col gap-6">
      <ul className="m-0 flex list-none flex-col divide-y divide-hairline overflow-hidden rounded-card border border-hairline bg-panel p-0 shadow-raise">
        {STEPS.map((s) => {
          const st = state.steps[s.key].status;
          return (
            <li key={s.key} className="flex items-center gap-3 px-4 py-3">
              <StatusLabel tone={st === "done" ? "ok" : st === "skipped" ? "neutral" : "warn"} className="w-[110px] shrink-0">
                {tx(`status.${st}`)}
              </StatusLabel>
              <span className="min-w-0 flex-1 text-[13.5px] text-ink">{tx(`steps.${s.key}.short`)}</span>
              {st !== "done" && (
                <Button size="sm" variant="link" onClick={() => onGo(s.key)}>
                  {t("finishStep")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      <div>
        <div className="eyebrow mb-2 text-ink-3">{t("checklistTitle")}</div>
        <ul className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2">
          {CHECKLIST.map((c) => (
            <li key={c.key} className="flex items-center gap-2 rounded-control border border-hairline bg-panel px-3 py-2.5 text-[13px] text-ink-2">
              <span className={cn("flex size-5 items-center justify-center rounded-full border", state.checklist.items[c.key] ? "border-ok bg-ok text-on-status" : "border-line")}>{state.checklist.items[c.key] && <IconCheck size={11} />}</span>
              {tx(`checklist.${c.key}`)}
            </li>
          ))}
        </ul>
      </div>
      {!canFinish(state) && <Callout tone="warn">{t("requiredLeft")}</Callout>}
      {error && (
        <p role="alert" className="m-0 text-[13px] text-block-ink">
          {error}
        </p>
      )}
      <div>
        <Button variant="primary" size="lg" disabled={!canFinish(state)} loading={update.isPending} onClick={finish} iconEnd={<IconArrowRight size={14} className="rtl:-scale-x-100" />}>
          {t("open")}
        </Button>
      </div>
    </div>
  );
}

/** Card wrapper used by the steps. */
export function StepCard({ title, meta, children, aside }: { title?: ReactNode; meta?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <section className="rounded-card border border-hairline bg-panel shadow-raise">
      {(title || aside) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-4 py-3">
          <div>
            {title && <h3 className="m-0 text-[14px] font-semibold text-ink">{title}</h3>}
            {meta && <p className="m-0 mt-0.5 text-[12.5px] text-ink-3">{meta}</p>}
          </div>
          {aside}
        </div>
      )}
      <div className="p-4">{children}</div>
    </section>
  );
}

export function OnboardingFallback() {
  return (
    <div className="mx-auto w-full max-w-[880px] p-6">
      <FormSkeleton fields={8} />
    </div>
  );
}
