"use client";

// SET-15 Security: workspace sign-in policy, data region, model training, my sessions; SET-17 delete workspace.
import { useState } from "react";
import { otherSessions, policyErrors, regionLabel, SESSION_TIMEOUTS, type SecurityPolicy, type SignInMethod } from "@/lib/api/security";
import { useRevokeSession, useSaveSecurityPolicy, useSecurityPolicy, useSessions } from "@/lib/api/security/hooks";
import { isConflictError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, Callout, Checkbox, Pill, Select, Switch } from "@/components/ui";
import { IconShield, IconLock } from "@/components/ui/icons";
import { formatRelative } from "@/lib/format";
import { Panel, PanelHead, QueryGate, ReadOnlyNote, SettingsPage, useHas, useRun, useSettingsT } from "../kit";
import { DeleteWorkspaceDialog, DeletionBanner } from "./deletion";

const METHODS: SignInMethod[] = ["password", "email_code", "google", "microsoft", "saml_sso"];

export function SecurityScreen() {
  const { t } = useSettingsT();
  const has = useHas();
  const q = useSecurityPolicy();
  const [deleting, setDeleting] = useState(false);
  return (
    <SettingsPage screen="SET-15" title={t("sections.security.label")} description={t("security.intro")} banner={<DeletionBanner />}>
      <QueryGate query={q} fields={6}>
        {() => <Policy policy={q.data!} canEdit={has("tenant:manage")} />}
      </QueryGate>
      <Sessions />
      {has("workspace:data") && (
        <Panel as="section" aria-labelledby="danger-h" className="border-block-line">
          <PanelHead title={<span id="danger-h">{t("security.danger.title")}</span>} meta={t("security.danger.meta")} />
          <div className="flex flex-wrap items-center justify-between gap-3 p-4">
            <p className="m-0 max-w-[60ch] text-[13px] text-ink-3">{t("security.danger.body")}</p>
            <Button variant="danger" onClick={() => setDeleting(true)}>
              {t("delete.title")}
            </Button>
          </div>
        </Panel>
      )}
      <DeleteWorkspaceDialog open={deleting} onClose={() => setDeleting(false)} />
    </SettingsPage>
  );
}

function Policy({ policy, canEdit }: { policy: SecurityPolicy; canEdit: boolean }) {
  const { t, tx } = useSettingsT();
  const save = useSaveSecurityPolicy();
  const run = useRun();
  const errorText = useErrorText();
  const [v, setV] = useState({ require_two_factor: policy.require_two_factor, allowed_sign_in: policy.allowed_sign_in, session_timeout_hours: policy.session_timeout_hours });
  const [error, setError] = useState<string | null>(null);
  const errors = policyErrors(v);
  const dirty = JSON.stringify(v) !== JSON.stringify({ require_two_factor: policy.require_two_factor, allowed_sign_in: policy.allowed_sign_in, session_timeout_hours: policy.session_timeout_hours });
  const lockOut = v.require_two_factor && !policy.require_two_factor && policy.members_without_two_factor > 0;
  return (
    <Panel as="section" aria-labelledby="policy-h">
      <PanelHead title={<span id="policy-h">{t("security.policy.title")}</span>} meta={t("security.policy.meta")} />
      <form
        noValidate
        className="flex flex-col gap-5 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (Object.keys(errors).length) return;
          setError(null);
          try {
            await save.mutateAsync({ current: policy, next: v });
            await run(async () => undefined, { success: t("security.saved") });
          } catch (err) {
            setError(isConflictError(err) ? t("security.conflict") : errorText(err));
          }
        }}
      >
        {!canEdit && <ReadOnlyNote>{t("security.readOnly")}</ReadOnlyNote>}
        <div className="flex flex-col gap-2">
          <Switch checked={v.require_two_factor} onChange={(require_two_factor) => setV((x) => ({ ...x, require_two_factor }))} disabled={!canEdit} label={t("security.twoFactor")} description={t("security.twoFactorHelp")} />
          {lockOut && <Callout tone="warn">{t("security.lockOut", { count: policy.members_without_two_factor })}</Callout>}
        </div>
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1 text-[13px] font-medium text-ink">{t("security.methods")}</legend>
          <div className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
            {METHODS.map((m) => (
              <Checkbox key={m} checked={v.allowed_sign_in.includes(m)} disabled={!canEdit} onChange={(on) => setV((x) => ({ ...x, allowed_sign_in: on ? [...x.allowed_sign_in, m] : x.allowed_sign_in.filter((y) => y !== m) }))} label={tx(`security.methodNames.${m}`)} />
            ))}
          </div>
          {errors.allowed_sign_in && <p role="alert" className="m-0 text-[12.5px] text-block-ink">{t("security.methodsError")}</p>}
        </fieldset>
        <Select label={t("security.sessionLength")} value={String(v.session_timeout_hours)} onChange={(h) => setV((x) => ({ ...x, session_timeout_hours: Number(h) }))} disabled={!canEdit} options={SESSION_TIMEOUTS.map((h) => ({ value: String(h), label: h < 24 ? t("security.hours", { count: h }) : t("security.days", { count: h / 24 }) }))} hint={t("security.sessionHelp")} className="max-w-[260px]" />
        <div className="grid gap-3 rounded-card bg-subtle p-3 sm:grid-cols-2">
          <div className="flex items-start gap-2.5">
            <IconShield size={15} className="mt-0.5 text-ink-3" />
            <div>
              <div className="text-[13px] font-medium text-ink">{t("security.region")}</div>
              <div className="text-[12.5px] text-ink-3">{regionLabel(policy.data_region)}</div>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <IconLock size={15} className="mt-0.5 text-ink-3" />
            <div>
              <div className="text-[13px] font-medium text-ink">{t("security.training")}</div>
              <div className="text-[12.5px] text-ink-3">{t("security.trainingValue")}</div>
            </div>
          </div>
        </div>
        {error && (
          <p role="alert" className="m-0 text-[12.5px] text-block-ink">
            {error}
          </p>
        )}
        {canEdit && (
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={!dirty || !!Object.keys(errors).length} loading={save.isPending}>
              {t("security.save")}
            </Button>
          </div>
        )}
      </form>
    </Panel>
  );
}

function Sessions() {
  const { t } = useSettingsT();
  const q = useSessions();
  const revoke = useRevokeSession();
  const run = useRun();
  const list = q.data ?? [];
  const others = otherSessions(list);
  return (
    <Panel as="section" aria-labelledby="sessions-h">
      <PanelHead
        title={<span id="sessions-h">{t("security.sessions.title")}</span>}
        meta={t("security.sessions.meta")}
        actions={
          others.length > 1 ? (
            <Button size="sm" variant="secondary" onClick={() => run(async () => { for (const s of others) await revoke.mutateAsync(s); }, { success: t("security.sessions.allOut") })}>
              {t("security.sessions.signOutOthers")}
            </Button>
          ) : null
        }
      />
      {q.isPending ? (
        <div className="skeleton m-4 h-24 rounded-control" />
      ) : (
        <ul className="m-0 list-none divide-y divide-hairline p-0">
          {list.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[13.5px] font-medium text-ink">
                  {t("security.sessions.device", { device: s.device, browser: s.browser })}
                  {s.current && <Pill tone="ok">{t("security.sessions.thisDevice")}</Pill>}
                </div>
                <div className="text-[12.5px] text-ink-4">
                  {s.location} · <span className="mono">{s.ip_masked}</span> · {s.current ? t("security.sessions.activeNow") : t("security.sessions.lastActive", { when: formatRelative(s.last_active_at) })}
                </div>
              </div>
              {!s.current && (
                <Button size="sm" variant="ghost" onClick={() => run(() => revoke.mutateAsync(s), { success: t("security.sessions.signedOut", { device: s.device }) })}>
                  {t("security.sessions.signOut")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
