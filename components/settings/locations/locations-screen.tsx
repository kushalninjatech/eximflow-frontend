"use client";

// SET-05 Branches and locations: offices, factories, warehouses; a tax id per site; one registered office.
import { useMemo, useState } from "react";
import { validateLocationForm, type Location, type LocationInput, type LocationKind } from "@/lib/api/locations";
import { useArchiveLocation, useCreateLocation, useLocations, useUpdateLocation } from "@/lib/api/locations/hooks";
import { useWorkspace } from "@/lib/api/workspace/hooks";
import { formatAddress } from "@/lib/api/workspace";
import { isApiError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { DependentsList, SectionDrawer, type FieldSpec, type FormValues } from "@/components/patterns";
import { Button, ConfirmDialog, CountryPicker, EmptyState, Flag, Pill, PortPicker, DropdownMenu, IconButton } from "@/components/ui";
import { IconPlus, IconMore, IconBuilding } from "@/components/ui/icons";
import { Panel, ReadOnlyNote, SettingsPage, str, throwIfErrors, useHas, useRun, useSettingsT } from "../kit";

const KINDS: LocationKind[] = ["office", "factory", "warehouse", "branch"];

export function LocationsScreen() {
  const { t, tx } = useSettingsT();
  const has = useHas();
  const canEdit = has("settings:manage");
  const q = useLocations();
  const ws = useWorkspace();
  const create = useCreateLocation();
  const update = useUpdateLocation();
  const archive = useArchiveLocation();
  const run = useRun();
  const errorText = useErrorText();
  const [editing, setEditing] = useState<Location | "new" | null>(null);
  const [archiving, setArchiving] = useState<Location | null>(null);
  const [archiveError, setArchiveError] = useState<unknown>(null);
  const rows = useMemo(() => [...(q.data ?? [])].sort((a, b) => Number(b.is_registered_office) - Number(a.is_registered_office) || a.name.localeCompare(b.name)), [q.data]);
  const r = editing === "new" ? null : editing;

  const fields: FieldSpec[] = [
    { name: "name", label: t("locations.fields.name"), type: "text", required: true, span: 2, placeholder: t("locations.placeholders.name") },
    { name: "kind", label: t("locations.fields.kind"), type: "select", required: true, options: KINDS.map((k) => ({ value: k, label: tx(`locations.kinds.${k}`) })) },
    { name: "country", label: t("locations.fields.country"), type: "custom", required: true, render: (p) => <CountryPicker id={p.id} label={t("locations.fields.country")} labelHidden value={p.value} onChange={(v) => p.onChange(v)} invalid={p.invalid} /> },
    { name: "line1", label: t("company.fields.line1"), type: "text", required: true, span: 2 },
    { name: "city", label: t("company.fields.city"), type: "text", required: true },
    { name: "region", label: t("company.fields.region"), type: "text" },
    { name: "postal_code", label: t("company.fields.postalCode"), type: "text" },
    { name: "default_port", label: t("locations.fields.port"), type: "custom", help: t("locations.help.port"), render: (p) => <PortPicker id={p.id} label={t("locations.fields.port")} labelHidden value={p.value} onChange={(v) => p.onChange(v)} invalid={p.invalid} country={String(p.values.country ?? "") || undefined} /> },
    { name: "tax_id_type", label: t("locations.fields.taxIdType"), type: "text", placeholder: "GSTIN, VAT, EIN…", section: t("locations.sections.tax") },
    { name: "tax_id", label: t("locations.fields.taxId"), type: "text", section: t("locations.sections.tax"), help: t("locations.help.taxId") },
    { name: "is_registered_office", label: t("locations.fields.registered"), type: "checkbox", span: 2, help: t("locations.help.registered") },
  ];

  const toInput = (v: FormValues): LocationInput => {
    const body: LocationInput = {
      name: str(v.name),
      kind: (str(v.kind) || "office") as LocationKind,
      address: { country: str(v.country), line1: str(v.line1), city: str(v.city), region: str(v.region) || null, postal_code: str(v.postal_code) || null },
      tax_id_type: str(v.tax_id_type).toUpperCase() || null,
      tax_id: str(v.tax_id).toUpperCase().replace(/\s+/g, "") || null,
      default_port: str(v.default_port).toUpperCase() || null,
      is_registered_office: v.is_registered_office === true,
    };
    const e = validateLocationForm(body);
    throwIfErrors(Object.fromEntries(Object.entries(e).map(([k, m]) => [k.replace(/^address\./, ""), m])));
    return body;
  };

  return (
    <SettingsPage
      screen="SET-05"
      title={t("sections.locations.label")}
      description={t("locations.intro")}
      actions={
        canEdit ? (
          <Button variant="primary" size="sm" icon={<IconPlus size={13} />} onClick={() => setEditing("new")}>
            {t("locations.add")}
          </Button>
        ) : null
      }
    >
      {!canEdit && <ReadOnlyNote>{t("locations.readOnly")}</ReadOnlyNote>}
      {q.isPending ? (
        <div className="grid gap-3 md:grid-cols-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="skeleton h-[132px] rounded-card" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <Panel>
          <EmptyState title={t("locations.empty.title")} drawing="doc">
            {t("locations.empty.body")}
          </EmptyState>
        </Panel>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2 ultra:grid-cols-3">
          {rows.map((l) => (
            <li key={l.id}>
              <Panel as="article" className="flex h-full flex-col gap-2 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3">
                      <IconBuilding size={15} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="m-0 truncate text-[14px] font-semibold text-ink">{l.name}</h3>
                        {l.is_registered_office && <Pill tone="ok">{t("locations.registeredOffice")}</Pill>}
                      </div>
                      <div className="text-[12.5px] text-ink-4">{tx(`locations.kinds.${l.kind}`)}</div>
                    </div>
                  </div>
                  {canEdit && (
                    <DropdownMenu
                      label={t("locations.actionsFor", { name: l.name })}
                      trigger={<IconButton label={t("locations.actionsFor", { name: l.name })} noTooltip icon={<IconMore size={15} />} variant="ghost" size="sm" />}
                      items={[
                        { key: "edit", label: t("common.edit"), onSelect: () => setEditing(l) },
                        ...(!l.is_registered_office ? [{ key: "ro", label: t("locations.makeRegistered"), onSelect: () => run(() => update.mutateAsync({ location: l, patch: { is_registered_office: true } }), { success: t("locations.nowRegistered", { name: l.name }) }) }] : []),
                        { kind: "separator" as const, key: "s" },
                        { key: "archive", label: t("common.archive"), tone: "danger" as const, onSelect: () => (setArchiveError(null), setArchiving(l)) },
                      ]}
                    />
                  )}
                </div>
                <p className="m-0 flex items-start gap-1.5 text-[13px] text-ink-2">
                  <Flag country={l.address.country} size={13} className="mt-1" />
                  {formatAddress(l.address)}
                </p>
                <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-ink-4">
                  {l.tax_id && (
                    <span>
                      {l.tax_id_type} <span className="mono text-ink-2">{l.tax_id}</span>
                    </span>
                  )}
                  {l.default_port && (
                    <span>
                      {t("locations.shipsFrom")} <span className="mono text-ink-2">{l.default_port}</span>
                    </span>
                  )}
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}

      <SectionDrawer
        key={r?.id ?? String(editing)}
        open={!!editing}
        onClose={() => setEditing(null)}
        title={r ? t("locations.editTitle", { name: r.name }) : t("locations.add")}
        saveLabel={r ? t("common.save") : t("locations.addConfirm")}
        fields={fields}
        width={620}
        initial={
          r
            ? { name: r.name, kind: r.kind, country: r.address.country, line1: r.address.line1, city: r.address.city, region: r.address.region ?? "", postal_code: r.address.postal_code ?? "", default_port: r.default_port ?? "", tax_id_type: r.tax_id_type ?? "", tax_id: r.tax_id ?? "", is_registered_office: r.is_registered_office }
            : { kind: "warehouse", country: ws.data?.country ?? "", is_registered_office: false }
        }
        onSave={async (v) => {
          const body = toInput(v);
          if (r) await update.mutateAsync({ location: r, patch: body });
          else await create.mutateAsync(body);
        }}
      />
      <ConfirmDialog
        open={!!archiving}
        onClose={() => setArchiving(null)}
        tone="danger"
        title={t("locations.archiveTitle", { name: archiving?.name ?? "" })}
        confirmLabel={t("locations.archiveConfirm")}
        onConfirm={async () => {
          const l = archiving!;
          try {
            await archive.mutateAsync(l);
            setArchiving(null);
            await run(async () => undefined, { success: t("common.archivedToast", { name: l.name }) });
          } catch (err) {
            setArchiveError(err);
          }
        }}
      >
        {isApiError(archiveError, "has_dependents") ? (
          <div className="flex flex-col gap-2">
            <p className="m-0 text-block-ink">{t("locations.inUse")}</p>
            <DependentsList dependents={archiveError.dependents} />
          </div>
        ) : archiveError ? (
          <p className="m-0 text-block-ink">{errorText(archiveError)}</p>
        ) : (
          t("locations.archiveBody")
        )}
      </ConfirmDialog>
    </SettingsPage>
  );
}
