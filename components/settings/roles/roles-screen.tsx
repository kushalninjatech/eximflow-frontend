"use client";

// SET-07 Roles and permissions: fixed roles, the permission matrix (mirrors the backend), custom roles (P1).
import Link from "next/link";
import { useMemo, useState } from "react";
import { PERMISSION_GROUPS, permissionsFor, ROLE_ORDER, type Permission, type Role } from "@/lib/api/roles/logic";
import type { CustomRole, CustomRoleInput, HiddenField } from "@/lib/api/roles";
import { useArchiveCustomRole, useCreateCustomRole, useCustomRoles, useRoles, useUpdateCustomRole } from "@/lib/api/roles/hooks";
import { Button, Checkbox, ConfirmDialog, Drawer, Pill, Select, TextInput, Textarea } from "@/components/ui";
import { IconCheck, IconPlus, IconEdit, IconArchive } from "@/components/ui/icons";
import { useErrorText } from "@/lib/i18n/errors";
import { cn } from "@/lib/cn";
import { DrawerBody, Panel, PanelHead, QueryGate, SettingsPage, useHas, useRun, useSettingsT } from "../kit";
import { useRoleText } from "../users/users-screen";

const HIDDEN: HiddenField[] = ["costs", "margins", "supplier_identity", "bank_details"];

export function RolesScreen() {
  const { t } = useSettingsT();
  const role = useRoleText();
  const has = useHas();
  const canManage = has("members:manage");
  const q = useRoles();
  const custom = useCustomRoles();
  const archive = useArchiveCustomRole();
  const run = useRun();
  const [editing, setEditing] = useState<CustomRole | "new" | null>(null);
  const [archiving, setArchiving] = useState<CustomRole | null>(null);
  const customRoles = (custom.data ?? []).filter((r) => !r.archived_at);

  return (
    <SettingsPage
      screen="SET-07"
      title={t("sections.roles.label")}
      description={t("roles.intro")}
      actions={
        canManage ? (
          <Button variant="secondary" size="sm" icon={<IconPlus size={13} />} onClick={() => setEditing("new")}>
            {t("roles.newRole")}
          </Button>
        ) : null
      }
    >
      <QueryGate query={q} skeleton={<div className="skeleton h-[420px] rounded-card" />}>
        {() => (
          <>
            <ul className="m-0 grid list-none gap-3 p-0 sm:grid-cols-2 xl:grid-cols-4">
              {ROLE_ORDER.map((r) => {
                const info = q.data!.find((x) => x.role === r);
                return (
                  <li key={r}>
                    <Panel className="flex h-full flex-col gap-1.5 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold text-ink">{role.name(r)}</span>
                        <Link href={`/settings/users?q=${r}`} className="hit-y text-[12px] text-action hover:underline">
                          {t("roles.members", { count: info?.member_count ?? 0 })}
                        </Link>
                      </div>
                      <p className="m-0 text-[12.5px] leading-[18px] text-ink-4">{role.description(r)}</p>
                      {info?.sees_full_bank_details && <Pill className="mt-auto self-start">{t("roles.seesBank")}</Pill>}
                    </Panel>
                  </li>
                );
              })}
            </ul>
            <Matrix custom={customRoles} />
          </>
        )}
      </QueryGate>

      <Panel as="section" aria-labelledby="custom-roles-h">
        <PanelHead title={<span id="custom-roles-h">{t("roles.customTitle")}</span>} meta={t("roles.customMeta")} />
        {custom.isPending ? (
          <div className="skeleton m-4 h-16 rounded-control" />
        ) : customRoles.length === 0 ? (
          <p className="m-0 px-4 py-6 text-[13px] text-ink-4">{t("roles.customEmpty")}</p>
        ) : (
          <ul className="m-0 list-none divide-y divide-hairline p-0">
            {customRoles.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-medium text-ink">{r.label}</span>
                    <Pill>{t("roles.basedOn", { role: role.name(r.based_on) })}</Pill>
                    {r.hidden_fields.map((h) => (
                      <Pill key={h} tone="warn">
                        {t("roles.hides", { what: t(`roles.hidden.${h}`) })}
                      </Pill>
                    ))}
                  </div>
                  <p className="m-0 mt-0.5 text-[12.5px] text-ink-4">{r.description || t("roles.permCount", { count: r.permissions.length })}</p>
                </div>
                {canManage && (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="ghost" icon={<IconEdit size={13} />} onClick={() => setEditing(r)}>
                      {t("common.edit")}
                    </Button>
                    <Button size="sm" variant="ghost" icon={<IconArchive size={13} />} onClick={() => setArchiving(r)}>
                      {t("common.archive")}
                    </Button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <CustomRoleDrawer editing={editing} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={!!archiving}
        onClose={() => setArchiving(null)}
        tone="danger"
        title={t("roles.archiveTitle", { name: archiving?.label ?? "" })}
        confirmLabel={t("roles.archiveConfirm")}
        onConfirm={async () => {
          const r = archiving!;
          setArchiving(null);
          await run(() => archive.mutateAsync(r), { success: t("common.archivedToast", { name: r.label }) });
        }}
      >
        {archiving?.member_count ? t("roles.archiveInUse", { count: archiving.member_count }) : t("roles.archiveBody")}
      </ConfirmDialog>
    </SettingsPage>
  );
}

/** Rows = permissions grouped; columns = roles. Scrolls sideways inside its box on small screens. */
function Matrix({ custom }: { custom: CustomRole[] }) {
  const { t } = useSettingsT();
  const role = useRoleText();
  const cols: { key: string; label: string; has: (p: Permission) => boolean }[] = [
    ...ROLE_ORDER.map((r) => ({ key: r, label: role.name(r), has: (p: Permission) => permissionsFor(r).has(p) })),
    ...custom.map((c) => ({ key: c.id, label: c.label, has: (p: Permission) => c.permissions.includes(p) })),
  ];
  return (
    <Panel as="section" aria-labelledby="matrix-h" className="overflow-hidden">
      <PanelHead title={<span id="matrix-h">{t("roles.matrixTitle")}</span>} meta={t("roles.matrixMeta")} />
      <div role="region" aria-labelledby="matrix-h" tabIndex={0} className="overflow-x-auto outline-none focus-visible:shadow-[inset_0_0_0_2px_var(--color-action)]">
        <table className="w-full min-w-[760px] border-collapse text-[13px]">
          <caption className="sr-only">{t("roles.matrixTitle")}</caption>
          <thead>
            <tr className="border-b border-line-soft">
              <th scope="col" className="sticky start-0 z-[1] bg-panel px-4 py-2.5 text-start text-[12px] font-medium text-ink-4">
                {t("roles.permission")}
              </th>
              {cols.map((c) => (
                <th key={c.key} scope="col" className="px-2 py-2.5 text-center text-[12px] font-medium text-ink-3">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          {PERMISSION_GROUPS.map((g) => (
            <tbody key={g.key}>
              <tr>
                <th colSpan={cols.length + 1} scope="colgroup" className="eyebrow bg-subtle px-4 py-1.5 text-start text-ink-4">
                  {t(`permGroups.${g.key}` as "permGroups.workspace")}
                </th>
              </tr>
              {g.permissions.map((p) => (
                <tr key={p} className="border-b border-hairline last:border-0 hover:bg-subtle/60">
                  <th scope="row" className="sticky start-0 z-[1] bg-panel px-4 py-2 text-start font-normal text-ink-2">
                    {role.perm(p)}
                  </th>
                  {cols.map((c) => (
                    <td key={c.key} className="px-2 py-2 text-center">
                      {c.has(p) ? (
                        <IconCheck size={14} className="inline text-ok-ink" aria-label={t("roles.yes")} />
                      ) : (
                        <span className="text-ink-6" aria-label={t("roles.no")}>
                          –
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </Panel>
  );
}

function CustomRoleDrawer({ editing, onClose }: { editing: CustomRole | "new" | null; onClose: () => void }) {
  const { t } = useSettingsT();
  const r = editing === "new" ? null : editing;
  return (
    <Drawer open={!!editing} onClose={onClose} title={r ? t("roles.editTitle", { name: r.label }) : t("roles.newRole")} description={t("roles.drawerBody")} size="md">
      {editing && (
        <DrawerBody>
          <CustomRoleForm key={r?.id ?? "new"} role={r} onDone={onClose} />
        </DrawerBody>
      )}
    </Drawer>
  );
}

function CustomRoleForm({ role: existing, onDone }: { role: CustomRole | null; onDone: () => void }) {
  const { t } = useSettingsT();
  const role = useRoleText();
  const create = useCreateCustomRole();
  const update = useUpdateCustomRole();
  const errorText = useErrorText();
  const [v, setV] = useState<CustomRoleInput>(() => existing ?? { label: "", description: "", based_on: "sales", permissions: [...permissionsFor("sales")].filter((p) => p !== "workspace:data"), hidden_fields: [] });
  const [error, setError] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const busy = create.isPending || update.isPending;
  const togglePerm = (p: Permission, on: boolean) => setV((x) => ({ ...x, permissions: on ? [...new Set([...x.permissions, p])] : x.permissions.filter((y) => y !== p) }));
  const toggleHidden = (h: HiddenField, on: boolean) => setV((x) => ({ ...x, hidden_fields: on ? [...x.hidden_fields, h] : x.hidden_fields.filter((y) => y !== h) }));
  const bases = useMemo(() => ROLE_ORDER.filter((r): r is Exclude<Role, "owner"> => r !== "owner"), []);
  const nameError = tried && !v.label.trim() ? t("roles.errors.name") : null;
  return (
    <form
      noValidate
      className="flex flex-col gap-5"
      onSubmit={async (e) => {
        e.preventDefault();
        setTried(true);
        if (!v.label.trim()) return;
        setError(null);
        try {
          if (existing) await update.mutateAsync({ role: existing, patch: v });
          else await create.mutateAsync(v);
          onDone();
        } catch (err) {
          setError(errorText(err));
        }
      }}
    >
      <TextInput label={t("roles.fields.name")} value={v.label} onChange={(label) => setV((x) => ({ ...x, label }))} error={nameError} placeholder={t("roles.placeholders.name")} />
      <Textarea label={t("roles.fields.description")} value={v.description} onChange={(description) => setV((x) => ({ ...x, description }))} rows={2} />
      <Select
        label={t("roles.fields.basedOn")}
        value={v.based_on}
        onChange={(b) => setV((x) => ({ ...x, based_on: b as Exclude<Role, "owner">, permissions: existing ? x.permissions : [...permissionsFor(b as Role)].filter((p) => p !== "workspace:data") }))}
        options={bases.map((b) => ({ value: b, label: role.name(b) }))}
        hint={t("roles.help.basedOn")}
      />
      <fieldset className="m-0 flex flex-col gap-3 border-0 p-0">
        <legend className="mb-2 text-[13px] font-medium text-ink">{t("roles.fields.permissions")}</legend>
        {PERMISSION_GROUPS.map((g) => (
          <div key={g.key} className="flex flex-col gap-1.5">
            <div className="eyebrow text-ink-4">{t(`permGroups.${g.key}` as "permGroups.workspace")}</div>
            <div className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
              {g.permissions.map((p) => (
                <Checkbox key={p} checked={v.permissions.includes(p)} disabled={p === "workspace:data"} onChange={(on) => togglePerm(p, on === true)} label={role.perm(p)} />
              ))}
            </div>
          </div>
        ))}
        <p className="m-0 text-[12px] text-ink-4">{t("roles.help.ownerOnly")}</p>
      </fieldset>
      <fieldset className="m-0 flex flex-col gap-1.5 border-0 p-0">
        <legend className="mb-2 text-[13px] font-medium text-ink">{t("roles.fields.hidden")}</legend>
        {HIDDEN.map((h) => (
          <Checkbox key={h} checked={v.hidden_fields.includes(h)} onChange={(on) => toggleHidden(h, on === true)} label={t(`roles.hidden.${h}`)} description={t(`roles.hiddenHelp.${h}`)} />
        ))}
      </fieldset>
      {error && (
        <p role="alert" className="m-0 text-[12.5px] text-block-ink">
          {error}
        </p>
      )}
      <div className={cn("sticky bottom-0 -mx-5 flex justify-end gap-2 border-t border-line-soft bg-panel/95 px-5 py-3 backdrop-blur")}>
        <Button variant="secondary" onClick={onDone}>
          {t("common.cancel")}
        </Button>
        <Button type="submit" variant="primary" loading={busy}>
          {existing ? t("common.save") : t("roles.create")}
        </Button>
      </div>
    </form>
  );
}
