"use client";

// ACC-01 Sign in: Clerk when configured; otherwise email + the demo workspace picker (one synthetic person per role).
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { TextInput } from "@/components/ui/text-input";
import { ShellIcon } from "../nav-icons";
import { DEMO_IDENTITIES, DEMO_SUBJECTS, DEMO_WORKSPACES, useSession, type DemoIdentity } from "@/lib/auth";
import { clearSignedOutFlag, initialsOf, useJustSignedOut } from "../session";
import { Avatar } from "../user-menu";
import { useT } from "../i18n";
import { ClerkWidget, clerkEnabled } from "./clerk";
import { AuthCard, AuthFrame, AuthHeading, Divider, Notice, authPrimary, authSecondary, emailValid } from "./frame";

/** Only same-site paths are followed after sign-in. */
export function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function SignInScreen() {
  const t = useT("shell");
  const router = useRouter();
  const params = useSearchParams();
  const client = useQueryClient();
  const next = safeNext(params.get("next"));
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  const auth = useSession();
  const justOut = useJustSignedOut();
  const people = DEMO_SUBJECTS.map((s) => DEMO_IDENTITIES[s]);
  const enter = (u: DemoIdentity) => {
    setPending(u.subject);
    clearSignedOutFlag();
    client.clear();
    auth.signInDemo(u.subject, DEMO_WORKSPACES[0].org);
    router.push(next);
  };

  const byEmail = (e: React.FormEvent) => {
    e.preventDefault();
    if (!emailValid(email)) return setError(t("access.signIn.emailInvalid"));
    const u = people.find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    if (!u) return setError(t("access.signIn.emailUnknown"));
    enter(u);
  };

  return (
    <AuthFrame>
      <AuthHeading title={t("access.signIn.title")} sub={t("access.signIn.sub")} />
      {(params.get("signedOut") || justOut) && <Notice tone="ok">{t("access.signIn.signedOut")}</Notice>}
      {params.get("reset") && <Notice tone="ok">{t("access.signIn.resetDone")}</Notice>}
      {clerkEnabled ? (
        <AuthCard>
          <ClerkWidget kind="sign-in" redirectUrl={next} />
        </AuthCard>
      ) : (
        <>
          <AuthCard>
            <form onSubmit={byEmail} noValidate className="flex flex-col gap-4">
              <TextInput
                label={t("access.fields.email")}
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(v: string) => {
                  setEmail(v);
                  setError(null);
                }}
                error={error}
                placeholder={t("access.fields.emailPlaceholder")}
              />
              <button type="submit" className={authPrimary} disabled={!!pending}>
                {t("access.signIn.continue")}
              </button>
            </form>
            <Divider>{t("access.or")}</Divider>
            <button type="button" className={authSecondary} disabled aria-describedby="sso-hint">
              <ShellIcon name="globe" size={15} />
              {t("access.signIn.google")}
            </button>
            <p id="sso-hint" className="m-0 mt-2 text-center text-[12px] text-ink-4">
              {t("access.signIn.ssoHint")}
            </p>
          </AuthCard>
          <section aria-labelledby="demo-title" className="mt-6">
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <h2 id="demo-title" className="m-0 text-[13px] font-semibold text-ink">
                {t("access.signIn.demoTitle")}
              </h2>
              <span className="text-[12px] text-ink-4">{DEMO_WORKSPACES[0].name}</span>
            </div>
            <p className="m-0 mb-3 text-[12.5px] leading-[18px] text-ink-3">{t("access.signIn.demoHint")}</p>
            <ul className="m-0 grid list-none grid-cols-1 gap-1.5 p-0 sm:grid-cols-2">
              {people.map((u) => (
                <li key={u.subject}>
                  <button
                    type="button"
                    onClick={() => enter(u)}
                    disabled={!!pending}
                    aria-label={t("access.signIn.continueAs", { name: u.name, role: t(`roles.${u.role}`) })}
                    className={cn(
                      "press flex min-h-12 w-full items-center gap-2.5 rounded-card border border-line bg-panel px-3 py-2 text-start transition-colors hover:border-ink-6 hover:bg-subtle disabled:opacity-60",
                      pending === u.subject && "border-action",
                    )}
                  >
                    <Avatar initials={initialsOf(u.name)} size={28} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-medium text-ink">{u.name}</span>
                      <span className="block truncate text-[11.5px] text-ink-4">
                        {t(`roles.${u.role}`)} · {t(`access.demoTitles.${u.subject}`)}
                      </span>
                    </span>
                    {pending === u.subject ? (
                      <span aria-hidden="true" className="size-3.5 animate-spin rounded-full border-2 border-line border-t-action" />
                    ) : (
                      <ShellIcon name="arrowRight" size={14} className="shrink-0 text-ink-5" />
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-2 text-[13px] text-ink-3">
        <span>
          {t("access.signIn.new")}{" "}
          <Link href="/sign-up" className="font-medium">
            {t("access.signIn.create")}
          </Link>
        </span>
        <Link href="/reset" className="hit font-medium">
          {t("access.signIn.forgot")}
        </Link>
      </div>
    </AuthFrame>
  );
}
