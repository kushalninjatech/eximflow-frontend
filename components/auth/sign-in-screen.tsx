"use client";

// ACC-01 Sign in (demo picker; Clerk's <SignIn /> when Clerk is configured)
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { LogoMark, Wordmark } from "@/components/shell/logo";
import { authKind, safeNext } from "@/lib/auth/config";
import { DEMO_IDENTITIES } from "@/lib/auth/demo";
import { DEMO_SUBJECTS, type DemoSubject } from "@/lib/auth/demo-subjects";
import { useSession } from "@/lib/auth/session-context";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n/provider";

const ClerkSignIn = dynamic(() => import("@clerk/nextjs").then((m) => m.SignIn), { ssr: false });

function initials(name: string): string {
  return name
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function SignInScreen() {
  const t = useT("auth");
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-canvas px-4 py-10">
      {/* a quiet horizon: the only decoration, in hairline tones */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[42vh] border-b border-hairline bg-subtle" />
      <div className="relative w-full max-w-[440px]">
        <div className="mb-7 flex items-center justify-center gap-2.5">
          <LogoMark width={40} height={26} id="signin" />
          <Wordmark className="text-[22px]" />
        </div>
        <section className="rounded-panel border border-hairline bg-panel shadow-lift" aria-labelledby="sign-in-title">
          <header className="border-b border-hairline px-6 pt-6 pb-5">
            <h1 id="sign-in-title" className="m-0 text-title text-ink">
              {t("signIn.title")}
            </h1>
            <p className="mt-1 mb-0 text-small text-ink-3">{t("signIn.subtitle")}</p>
          </header>
          {authKind === "clerk" ? (
            <div className="p-6">
              <ClerkSignIn routing="hash" forceRedirectUrl={next} />
            </div>
          ) : (
            <DemoPicker next={next} />
          )}
        </section>
        <p className="mt-5 text-center text-caption text-ink-4">{t("signIn.footer")}</p>
      </div>
    </main>
  );
}

function DemoPicker({ next }: { next: string }) {
  const t = useT("auth");
  const { signInDemo } = useSession();
  const router = useRouter();
  const [picked, setPicked] = useState<DemoSubject>("demo_owner");
  const [busy, setBusy] = useState(false);
  const groupId = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const go = (subject: DemoSubject) => {
    setBusy(true);
    signInDemo(subject);
    router.replace(next);
  };

  // Radio-group keyboard model: arrows move and select, Enter signs in.
  const onKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    const delta = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (delta) {
      e.preventDefault();
      const j = (i + delta + DEMO_SUBJECTS.length) % DEMO_SUBJECTS.length;
      setPicked(DEMO_SUBJECTS[j]);
      refs.current[j]?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(DEMO_SUBJECTS[i]);
    }
  };

  const who = DEMO_IDENTITIES[picked];
  return (
    <div className="px-3 pt-4 pb-5 sm:px-4">
      <div className="mb-2.5 flex items-baseline justify-between px-3">
        <h2 id={groupId} className="m-0 text-body-strong text-ink">
          {t("signIn.demoTitle")}
        </h2>
        <span className="text-caption text-ink-4">Meridian Exports</span>
      </div>
      <p className="mx-3 mt-0 mb-3 text-small text-ink-3">{t("signIn.demoHint")}</p>
      <div role="radiogroup" aria-labelledby={groupId} className="flex flex-col gap-0.5">
        {DEMO_SUBJECTS.map((s, i) => {
          const id = DEMO_IDENTITIES[s];
          const on = s === picked;
          return (
            <button
              key={s}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              onClick={() => setPicked(s)}
              onDoubleClick={() => go(s)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                "press group flex min-h-12 w-full items-center gap-3 rounded-card border px-3 py-2 text-start transition-colors",
                on ? "border-action-line bg-action-tint" : "border-transparent hover:bg-subtle",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-caption",
                  on ? "bg-action text-on-action" : "bg-line-soft text-ink-3 group-hover:bg-hover",
                )}
              >
                {initials(id.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline gap-2">
                  <span className="truncate text-body-strong text-ink">{id.name}</span>
                  <span className={cn("text-caption", on ? "text-action" : "text-ink-4")}>{t(`roles.${s}`)}</span>
                </span>
                <span className="block truncate text-small text-ink-4">{t(`roleHints.${s}`)}</span>
              </span>
              <span aria-hidden="true" className={cn("size-4 shrink-0 rounded-full border-[1.5px]", on ? "border-[5px] border-action" : "border-ink-6")} />
            </button>
          );
        })}
      </div>
      <div className="px-1 pt-4 sm:px-0">
        <button
          type="button"
          disabled={busy}
          onClick={() => go(picked)}
          className="press inline-flex h-11 w-full items-center justify-center rounded-control bg-ink px-4 text-body-strong text-on-ink hover:bg-navy disabled:opacity-60"
        >
          {busy ? t("signIn.signingIn") : t("signIn.continueAs", { name: who.name })}
        </button>
      </div>
    </div>
  );
}
