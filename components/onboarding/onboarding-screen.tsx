"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useRef, useState } from "react";
import { packFor, useCountryPacks, useTenant } from "@/lib/api/settings";
import { cn } from "@/lib/cn";
import { LogoMark, Wordmark } from "@/components/shell/logo";
import { IconCheck } from "@/components/ui/icons";
import { CompanyStep } from "./company-step";
import { ConnectStep } from "./connect-step";
import { ImportStep } from "./import-step";
import { LanesStep } from "./lanes-step";
import { TeamStep } from "./team-step";
import { STEPS, isStepKey, type StepHandle, type StepKey } from "./steps";

/** Reads `?step=`; must render inside <Suspense> (useSearchParams). */
export function OnboardingScreen() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const raw = params.get("step");
  const step: StepKey = isStepKey(raw) ? raw : "company";
  const index = STEPS.findIndex((s) => s.key === step);
  const last = index === STEPS.length - 1;

  const tenant = useTenant();
  const packs = useCountryPacks();
  const pack = tenant.data ? packFor(packs.data, tenant.data.country) : undefined;

  const [done, setDone] = useState<StepKey[]>([]);
  const [busy, setBusy] = useState(false);
  const companyRef = useRef<StepHandle>(null);
  const connectRef = useRef<StepHandle>(null);
  const importRef = useRef<StepHandle>(null);
  const lanesRef = useRef<StepHandle>(null);
  const teamRef = useRef<StepHandle>(null);

  const go = (key: StepKey) => {
    // Native history keeps useSearchParams in sync without a server round-trip.
    window.history.replaceState(null, "", `${pathname}?step=${key}`);
    window.scrollTo({ top: 0 });
  };

  const finish = () => router.push("/");

  const advance = async (validate: boolean) => {
    if (validate) {
      setBusy(true);
      try {
        const handles = { company: companyRef, connect: connectRef, import: importRef, lanes: lanesRef, team: teamRef };
        const ok = (await handles[step].current?.submit()) ?? true;
        if (!ok) return;
        setDone((d) => (d.includes(step) ? d : [...d, step]));
      } finally {
        setBusy(false);
      }
    }
    if (last) finish();
    else go(STEPS[index + 1].key);
  };

  const detail = (key: StepKey, fallback?: string) =>
    key === "company" ? `${[...(pack?.tax_ids.map((t) => t.label) ?? []), "addresses"].join(", ")}` : fallback;

  return (
    <div className="flex min-h-screen flex-wrap bg-canvas">
      <aside aria-label="Setup steps" className="flex flex-[0_0_300px] flex-col gap-7 px-6 py-7 max-shell:hidden">
        <div className="flex items-center gap-2.5">
          <LogoMark id="ob" />
          <Wordmark />
        </div>
        <div>
          <div className="text-[20px] font-semibold tracking-[-0.015em]">Set up {tenant.data?.trading_name ?? "your workspace"}</div>
          <div className="mt-1 text-[13px] text-ink-4">About 15 minutes. You can skip any step.</div>
        </div>
        <ol className="m-0 flex list-none flex-col gap-1 p-0">
          {STEPS.map((s, i) => {
            const cur = s.key === step;
            const isDone = done.includes(s.key) && !cur;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => go(s.key)}
                  aria-current={cur ? "step" : undefined}
                  className={cn("press flex w-full items-start gap-3 rounded-[10px] px-3 py-2.5 text-left", cur ? "bg-white shadow-raise" : "hover:bg-hover")}
                >
                  <span
                    className={cn(
                      "flex size-[22px] shrink-0 items-center justify-center rounded-full border-[1.5px] text-[11.5px] font-semibold",
                      isDone ? "border-ok bg-ok text-white" : cur ? "border-ink bg-ink text-white" : "border-ink-6 bg-white text-ink-4",
                    )}
                  >
                    {isDone ? <IconCheck size={12} aria-hidden="true" /> : i + 1}
                    {isDone && <span className="sr-only">Done:</span>}
                  </span>
                  <span>
                    <span className={cn("block", cur ? "font-semibold text-ink" : isDone ? "font-medium text-ink" : "font-medium text-ink-3")}>{s.title}</span>
                    <span className="mt-0.5 block text-[12.5px] text-ink-4">{detail(s.key, "detail" in s ? s.detail : undefined)}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="mt-auto text-[12.5px] text-ink-4">Need help? Our team can import your data for you.</div>
      </aside>

      <main className="flex min-w-0 flex-[999_1_560px] p-2 max-shell:p-0">
        <div className="flex min-h-[calc(100vh-16px)] flex-1 flex-col rounded-panel border border-line bg-white max-shell:min-h-screen max-shell:rounded-none max-shell:border-0">
          <div className="flex flex-col gap-2 px-4 pt-4 shell:hidden">
            <div className="flex items-center gap-2">
              <LogoMark id="obm" width={28} height={18} />
              <span className="text-[13px] font-medium">Set up {tenant.data?.trading_name ?? "your workspace"}</span>
            </div>
            <div className="flex justify-between text-[12.5px] text-ink-4">
              <span>
                Step {index + 1} of {STEPS.length}
              </span>
              <span>{STEPS[index].title}</span>
            </div>
            <div
              className="h-1 overflow-hidden rounded bg-line-soft"
              role="progressbar"
              aria-label="Setup progress"
              aria-valuemin={1}
              aria-valuemax={STEPS.length}
              aria-valuenow={index + 1}
            >
              <div className="h-1 rounded bg-ai transition-[width] duration-300 ease-out-expo" style={{ width: `${((index + 1) / STEPS.length) * 100}%` }} />
            </div>
          </div>

          <div className="flex w-full max-w-[880px] flex-1 flex-col gap-6 px-4 pb-7 pt-5 md:px-12 md:py-10">
            <div hidden={step !== "company"}>
              <CompanyStep ref={companyRef} />
            </div>
            <div hidden={step !== "connect"}>
              <ConnectStep ref={connectRef} />
            </div>
            <div hidden={step !== "import"}>
              <ImportStep ref={importRef} />
            </div>
            <div hidden={step !== "lanes"}>
              <LanesStep ref={lanesRef} />
            </div>
            <div hidden={step !== "team"}>
              <TeamStep ref={teamRef} />
            </div>
          </div>

          <div className="sticky bottom-0 flex items-center justify-between gap-2.5 rounded-b-panel border-t border-line-soft bg-white px-[clamp(16px,4vw,48px)] py-4 max-shell:rounded-none">
            <button
              type="button"
              onClick={() => go(STEPS[Math.max(0, index - 1)].key)}
              className={cn("press h-11 rounded-[9px] border border-control bg-white px-4 font-medium text-ink-2 hover:bg-subtle md:h-10", index === 0 && "invisible")}
            >
              Back
            </button>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => advance(false)} disabled={busy} className="press h-11 px-3.5 text-ink-4 hover:text-ink md:h-10">
                Skip
              </button>
              <button
                type="button"
                onClick={() => advance(true)}
                disabled={busy}
                className={cn(
                  "press h-11 rounded-[9px] px-5 font-medium text-white disabled:opacity-60 md:h-10",
                  last ? "bg-gradient-to-r from-action to-ai-blue hover:from-action-hover" : "bg-ink hover:bg-navy",
                )}
              >
                {busy ? "Saving…" : last ? "Open my workspace" : "Continue"}
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

export function OnboardingFallback() {
  return <div className="min-h-screen bg-canvas" aria-busy="true" />;
}
