"use client";

// ACC-03 Accept invitation: shows the workspace and role, then joins (signing up when the person is new).
import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { TextInput } from "@/components/ui/text-input";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { mockResponse } from "@/lib/api/core";
import { formatDate } from "@/lib/format";
import { DEMO_IDENTITIES, DEMO_SUBJECTS, DEMO_WORKSPACES, useSession } from "@/lib/auth";
import type { Role } from "@/lib/permissions";
import { initialsOf } from "../session";
import { Avatar } from "../user-menu";
import { WorkspaceMark } from "../workspace-switcher";
import { useT } from "../i18n";
import { AuthCard, AuthFrame, AuthHeading, Notice, authPrimary, authSecondary } from "./frame";

interface Invitation {
  token: string;
  status: "pending" | "expired" | "accepted";
  workspace: { id: string; org: string; name: string; initial: string; country: string };
  role: Role;
  email: string;
  invitedBy: { name: string; initials: string };
  expiresAt: string;
}

// MOCK: GET /invitations/{token} not in openapi.json (invitations are listed per workspace; the public lookup by token
// and POST /invitations/{token}/accept are expected with Clerk organisation invitations).
async function fetchInvitation(token: string): Promise<Invitation | null> {
  const ws = DEMO_WORKSPACES[0];
  const base = {
    token,
    workspace: { id: ws.tenantId, org: ws.org, name: ws.name, initial: ws.name[0], country: ws.country },
    role: "operations" as Role,
    email: "new.colleague@meridian.example",
    invitedBy: { name: DEMO_IDENTITIES.demo_owner.name, initials: initialsOf(DEMO_IDENTITIES.demo_owner.name) },
    expiresAt: new Date(Date.now() + 6 * 86_400_000).toISOString(),
  };
  if (token === "missing" || token.length < 3) return mockResponse(null);
  if (token === "expired") return mockResponse({ ...base, status: "expired", expiresAt: new Date(Date.now() - 2 * 86_400_000).toISOString() });
  if (token === "used") return mockResponse({ ...base, status: "accepted" });
  return mockResponse({ ...base, status: "pending" });
}

export function InviteScreen({ token }: { token: string }) {
  const t = useT("shell");
  const router = useRouter();
  const client = useQueryClient();
  const auth = useSession();
  const q = useQuery({ queryKey: ["invitations", token], queryFn: () => fetchInvitation(token) });
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const inv = q.data;

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!name.trim()) errs.name = t("access.signUp.nameRequired");
    if (password.length < 10) errs.password = t("access.signUp.passwordShort");
    setErrors(errs);
    if (Object.keys(errs).length || !inv) return;
    setBusy(true);
    await new Promise((r) => setTimeout(r, 500));
    client.clear();
    const person = DEMO_SUBJECTS.find((s) => DEMO_IDENTITIES[s].role === inv.role) ?? "demo_owner";
    auth.signInDemo(person, inv.workspace.org);
    router.push("/");
  };

  if (q.isPending)
    return (
      <AuthFrame>
        <div aria-busy="true" className="flex flex-col gap-3">
          <div className="h-8 w-2/3 animate-pulse rounded bg-hover" />
          <div className="h-4 w-full animate-pulse rounded bg-hover" />
          <div className="mt-4 h-48 animate-pulse rounded-panel bg-hover" />
        </div>
      </AuthFrame>
    );

  if (!inv)
    return (
      <AuthFrame>
        <AuthHeading eyebrow={t("access.invite.eyebrow")} title={t("access.invite.missingTitle")} sub={t("access.invite.missingBody")} />
        <Link href="/sign-in" className={authPrimary}>
          {t("access.invite.toSignIn")}
        </Link>
      </AuthFrame>
    );

  const role = t(`roles.${inv.role}`);
  return (
    <AuthFrame>
      <AuthHeading
        eyebrow={t("access.invite.eyebrow")}
        title={t("access.invite.title", { workspace: inv.workspace.name })}
        sub={t("access.invite.sub", { name: inv.invitedBy.name, role })}
      />
      <AuthCard className="mb-4">
        <div className="flex items-center gap-3">
          <WorkspaceMark ws={{ id: inv.workspace.id, initial: inv.workspace.initial }} size={40} />
          <div className="min-w-0 flex-1">
            <p className="m-0 truncate text-[15px] font-semibold text-ink">{inv.workspace.name}</p>
            <p className="m-0 text-[12.5px] text-ink-4">{t("access.invite.as", { role, email: inv.email })}</p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 border-t border-line pt-3 text-[12.5px] text-ink-3">
          <Avatar initials={inv.invitedBy.initials} size={22} />
          <span className="min-w-0 flex-1 truncate">{t("access.invite.from", { name: inv.invitedBy.name })}</span>
          <span className="shrink-0 text-ink-4">{inv.status === "expired" ? t("access.invite.expiredOn", { date: formatDate(inv.expiresAt) }) : t("access.invite.expires", { date: formatDate(inv.expiresAt) })}</span>
        </div>
      </AuthCard>
      {inv.status === "expired" ? (
        <>
          <Notice tone="warn">{t("access.invite.expiredBody", { name: inv.invitedBy.name })}</Notice>
          <Link href="/sign-in" className={authSecondary}>
            {t("access.invite.toSignIn")}
          </Link>
        </>
      ) : inv.status === "accepted" ? (
        <>
          <Notice tone="ok">{t("access.invite.usedBody")}</Notice>
          <Link href={`/sign-in?next=/`} className={authPrimary}>
            {t("access.invite.toSignIn")}
          </Link>
        </>
      ) : (
        <AuthCard>
          <form onSubmit={join} noValidate className="flex flex-col gap-4">
            <TextInput label={t("access.fields.email")} value={inv.email} readOnly disabled onChange={() => {}} />
            <TextInput label={t("access.fields.name")} autoComplete="name" value={name} onChange={(v: string) => setName(v)} error={errors.name} />
            <TextInput label={t("access.fields.password")} type="password" autoComplete="new-password" value={password} onChange={(v: string) => setPassword(v)} error={errors.password} hint={t("access.signUp.passwordHint")} />
            <button type="submit" className={authPrimary} disabled={busy}>
              {busy ? t("access.invite.joining") : t("access.invite.join", { workspace: inv.workspace.name })}
            </button>
            <p className="m-0 text-center text-[12.5px] text-ink-4">
              {t("access.invite.haveAccount")}{" "}
              <Link href={`/sign-in?next=${encodeURIComponent(`/invite/${token}`)}`} className="font-medium">
                {t("access.signUp.signIn")}
              </Link>
            </p>
          </form>
        </AuthCard>
      )}
    </AuthFrame>
  );
}
