"use client";

// PRD-03c Units and packing (opens PRD-04)
import { useMemo, useState } from "react";
import { ArchiveDialog, NotStated } from "@/components/patterns";
import { Button, DropdownMenu, IconBox, IconMore, IconPlus, IconTrash, NumberInput, Pill, Skeleton, Switch, UnitPicker, useToast } from "@/components/ui";
import { isConflictError } from "@/lib/api/core/errors";
import { useT } from "@/lib/i18n";
import { checkConversions, planPacking, specOf, type PackingRead, type ProductDetail } from "@/lib/api/products";
import { useArchivePacking, usePackings, useProductUnits, useSaveProductUnits, useUpdatePacking } from "@/lib/api/products/hooks";
import { PackingDialog } from "../packing-dialog";
import { useUnitReference } from "../packing-context";
import { issuesByField, Section, useApiErrorText, useIssueText, useLooseT } from "../shared";

export function PackingTab({ product: p, readOnly }: { product: ProductDetail; readOnly: boolean }) {
  const t = useT("products");
  const [showArchived, setShowArchived] = useState(false);
  const units = useProductUnits(p.id);
  const packings = usePackings(p.id, showArchived);
  const [editing, setEditing] = useState<{ packing: PackingRead | null } | null>(null);
  const [archiving, setArchiving] = useState<PackingRead | null>(null);
  const archive = useArchivePacking(p.id);
  const update = useUpdatePacking(p.id);
  const toast = useToast();
  const errorText = useApiErrorText("products");
  const ref = useUnitReference();
  const live = (packings.data ?? []).filter((x) => !x.archived_at);

  return (
    <div className="flex flex-col gap-5">
      <UnitsSection product={p} readOnly={readOnly} />

      <Section
        id="prd-packings"
        title={t("packing.title")}
        description={t("packing.subtitle")}
        actions={
          <>
            <Switch size="sm" checked={showArchived} onChange={setShowArchived} label={t("packing.showArchived")} />
            {!readOnly && (
              <Button size="sm" variant="secondary" icon={<IconPlus size={14} />} onClick={() => setEditing({ packing: null })}>
                {t("packing.add")}
              </Button>
            )}
          </>
        }
      >
        {packings.isLoading ? (
          <div className="flex flex-col gap-2 p-4">
            {[0, 1].map((i) => (
              <Skeleton key={i} className="h-12" />
            ))}
          </div>
        ) : (packings.data ?? []).length === 0 ? (
          <div className="flex flex-col items-start gap-2 px-5 py-8">
            <IconBox size={20} className="text-ink-4" />
            <p className="m-0 text-[14px] font-medium text-ink">{t("packing.emptyTitle")}</p>
            <p className="m-0 max-w-prose text-[13px] text-ink-4">{t("packing.emptyBody")}</p>
            {!readOnly && (
              <Button size="sm" variant="primary" icon={<IconPlus size={14} />} onClick={() => setEditing({ packing: null })}>
                {t("packing.add")}
              </Button>
            )}
          </div>
        ) : (
          <>
            <div className="overflow-x-auto max-md:hidden">
              <table className="w-full min-w-[860px] border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-line-soft text-[12px] text-ink-4">
                    <th className="px-4 py-2 text-start font-medium md:ps-5">{t("packing.name")}</th>
                    <th className="px-2 py-2 text-start font-medium">{t("packing.packageType")}</th>
                    <th className="px-2 py-2 text-end font-medium">{t("packing.qtyPerPackage")}</th>
                    <th className="px-2 py-2 text-end font-medium">{t("packing.nettaregross")}</th>
                    <th className="px-2 py-2 text-end font-medium">{t("packing.dims")}</th>
                    <th className="px-2 py-2 text-end font-medium">{t("packing.cbm")}</th>
                    <th className="px-2 py-2 text-end font-medium">{t("packing.perPalletShort")}</th>
                    <th className="px-2 py-2 text-start font-medium">{t("packing.containers")}</th>
                    <th className="w-12 px-2 py-2" aria-label={t("packing.actions")} />
                  </tr>
                </thead>
                <tbody>
                  {(packings.data ?? []).map((k) => (
                    <tr key={k.id} className={`h-row border-b border-line-soft last:border-0 ${k.archived_at ? "text-ink-4" : ""}`}>
                      <td className="px-4 py-2 md:ps-5">
                        <span className="flex items-center gap-2">
                          <span className="font-medium text-ink">{k.name}</span>
                          {k.is_default && <Pill tone="info">{t("packing.default")}</Pill>}
                          {k.archived_at && <Pill>{t("packing.archived")}</Pill>}
                        </span>
                      </td>
                      <td className="px-2 py-2 text-ink-2">
                        <span className="mono text-[12px] text-ink-4">{k.package_type}</span> {k.package_type_name ?? ref.packageName(k.package_type)}
                        {k.inner_package_type && <span className="text-ink-4"> · {t("packing.inner", { count: k.inner_count ?? 0, type: ref.packageName(k.inner_package_type) })}</span>}
                      </td>
                      <td className="mono tabular px-2 py-2 text-end">
                        {k.quantity_per_package} <span className="text-ink-4">{k.quantity_unit}</span>
                      </td>
                      <td className="mono tabular px-2 py-2 text-end text-ink-2">{k.net_weight || k.gross_weight ? `${k.net_weight ?? "—"} / ${k.tare_weight ?? "—"} / ${k.gross_weight ?? "—"} ${k.weight_unit ?? ""}` : <NotStated />}</td>
                      <td className="mono tabular px-2 py-2 text-end text-ink-2">{k.length ? `${k.length}×${k.width}×${k.height} ${k.dimension_unit ?? ""}` : <NotStated />}</td>
                      <td className="mono tabular px-2 py-2 text-end">{k.volume_cbm ?? "—"}</td>
                      <td className="mono tabular px-2 py-2 text-end">{k.packages_per_pallet ?? "—"}</td>
                      <td className="px-2 py-2 text-[12.5px] text-ink-3">{k.container_fill.length ? k.container_fill.map((c) => `${c.container_type}: ${c.packages}`).join(" · ") : "—"}</td>
                      <td className="px-2 py-2 text-end">
                        {!readOnly && !k.archived_at && <PackingMenu k={k} onEdit={() => setEditing({ packing: k })} onDefault={() => update.mutateAsync({ packingId: k.id, body: { is_default: true }, version: k.version }).then(() => toast(t("packing.madeDefault", { name: k.name }), { tone: "ok" })).catch((e) => toast(errorText(e), { tone: "block" }))} onArchive={() => setArchiving(k)} />}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="m-0 flex list-none flex-col divide-y divide-line-soft p-0 md:hidden">
              {(packings.data ?? []).map((k) => (
                <li key={k.id} className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-ink">{k.name}</span>
                      {k.is_default && <Pill tone="info">{t("packing.default")}</Pill>}
                      {k.archived_at && <Pill>{t("packing.archived")}</Pill>}
                    </span>
                    <span className="text-[12.5px] text-ink-3">
                      {k.quantity_per_package} {k.quantity_unit} · {k.package_type_name ?? ref.packageName(k.package_type)}
                    </span>
                    <span className="mono tabular text-[12px] text-ink-4">
                      {k.gross_weight ? `${k.gross_weight} ${k.weight_unit ?? ""} ${t("packing.grossShort")}` : ""} {k.volume_cbm ? ` · ${k.volume_cbm} m³` : ""}
                    </span>
                  </div>
                  {!readOnly && !k.archived_at && <PackingMenu k={k} onEdit={() => setEditing({ packing: k })} onDefault={() => update.mutateAsync({ packingId: k.id, body: { is_default: true }, version: k.version }).catch((e) => toast(errorText(e), { tone: "block" }))} onArchive={() => setArchiving(k)} />}
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      {live.length > 0 && <PlanSection packings={live} />}

      {editing && <PackingDialog product={p} units={units.data} packing={editing.packing} isFirst={live.length === 0} onClose={() => setEditing(null)} />}
      {archiving && (
        <ArchiveDialog
          open
          onClose={() => setArchiving(null)}
          label={archiving.name}
          noun={t("packing.noun")}
          onConfirm={() => archive.mutateAsync({ packingId: archiving.id, version: archiving.version })}
          dependentHref={(d, r) => (d.subject_type === "price_list" ? `/price-lists?q=${encodeURIComponent(r)}` : undefined)}
        />
      )}
    </div>
  );
}

function PackingMenu({ k, onEdit, onDefault, onArchive }: { k: PackingRead; onEdit: () => void; onDefault: () => void; onArchive: () => void }) {
  const t = useT("products");
  return (
    <DropdownMenu
      label={t("packing.actionsFor", { name: k.name })}
      trigger={
        <button type="button" aria-label={t("packing.actionsFor", { name: k.name })} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-ink max-md:size-11">
          <IconMore size={16} />
        </button>
      }
      items={[
        { key: "edit", label: t("packing.edit"), onSelect: onEdit },
        ...(k.is_default ? [] : [{ key: "default", label: t("packing.makeDefaultShort"), onSelect: onDefault }]),
        { kind: "separator" as const, key: "sep" },
        { key: "archive", label: t("packing.archive"), tone: "danger" as const, onSelect: onArchive },
      ]}
    />
  );
}

function UnitsSection({ product: p, readOnly }: { product: ProductDetail; readOnly: boolean }) {
  const t = useT("products");
  const issueText = useIssueText("products");
  const errorText = useApiErrorText("products");
  const toast = useToast();
  const ref = useUnitReference();
  const units = useProductUnits(p.id);
  const save = useSaveProductUnits(p.id);
  const [rows, setRows] = useState<{ unit: string; factor: string; fixed?: boolean }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = units.data?.base_unit ?? p.unit;
  const editing = rows !== null;
  const check = useMemo(() => (rows ? checkConversions(base, rows.filter((r) => r.unit).map((r) => ({ unit: r.unit, factor: r.factor || null })), ref.facts) : null), [rows, base, ref.facts]);
  const errs = check ? issuesByField(check.issues, issueText) : {};

  return (
    <Section
      id="prd-units"
      title={t("units.title")}
      description={t("units.subtitle", { base: `${base} · ${ref.unitName(base)}` })}
      actions={
        !readOnly && !editing ? (
          <Button size="sm" variant="secondary" onClick={() => setRows((units.data?.conversions ?? []).map((c) => ({ unit: c.unit, factor: c.fixed ? "" : c.factor, fixed: c.fixed })))}>
            {t("units.edit")}
          </Button>
        ) : undefined
      }
    >
      {units.isLoading ? (
        <div className="p-4">
          <Skeleton className="h-10" />
        </div>
      ) : !editing ? (
        (units.data?.conversions ?? []).length === 0 ? (
          <p className="m-0 px-4 py-5 text-[13px] text-ink-4 md:px-5">{t("units.empty", { base })}</p>
        ) : (
          <ul className="m-0 grid list-none grid-cols-1 gap-2 p-4 sm:grid-cols-2 wide:grid-cols-3 md:px-5">
            {(units.data?.conversions ?? []).map((c) => (
              <li key={c.unit} className="flex items-center justify-between gap-2 rounded-control border border-hairline bg-subtle px-3 py-2">
                <span className="mono tabular text-[13px] text-ink">
                  1 {c.unit} = {c.factor} {base}
                </span>
                <span className="flex items-center gap-1.5 text-[12px] text-ink-4">
                  {c.name}
                  {c.fixed && <Pill>{t("units.fixed")}</Pill>}
                </span>
              </li>
            ))}
          </ul>
        )
      ) : (
        <div className="flex flex-col gap-3 px-4 py-4 md:px-5">
          {error && (
            <p role="alert" className="m-0 rounded-control border border-block-line bg-block-tint px-3 py-2 text-[13px] text-block-ink">
              {error}
            </p>
          )}
          {rows.map((r, i) => {
            const fixed = check?.conversions.get(r.unit) && ref.facts.get(r.unit)?.factor && ref.facts.get(base)?.factor && ref.facts.get(r.unit)?.kind === ref.facts.get(base)?.kind;
            return (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
                <UnitPicker label={t("units.unit")} value={r.unit} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, unit: v } : x)))} error={errs[`conversions.${i}.unit`]} />
                <NumberInput
                  label={t("units.factor", { base })}
                  value={fixed && !r.factor ? (check?.conversions.get(r.unit) ? String(check.conversions.get(r.unit)) : "") : r.factor}
                  onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, factor: v } : x)))}
                  scale={12}
                  min="0"
                  disabled={!!fixed}
                  hint={fixed ? t("units.fixedHint") : undefined}
                  error={errs[`conversions.${i}.factor`]}
                />
                <button type="button" aria-label={t("units.remove", { unit: r.unit || String(i + 1) })} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="mb-0.5 flex size-9 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-block-ink max-md:size-11">
                  <IconTrash size={14} />
                </button>
              </div>
            );
          })}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Button size="sm" variant="dashed" icon={<IconPlus size={14} />} onClick={() => setRows([...rows, { unit: "", factor: "" }])}>
              {t("units.add")}
            </Button>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => { setRows(null); setError(null); }}>
                {t("form.cancel")}
              </Button>
              <Button
                size="sm"
                variant="primary"
                loading={save.isPending}
                disabled={!!check?.issues.length}
                onClick={async () => {
                  if (!units.data) return;
                  setError(null);
                  try {
                    await save.mutateAsync({ body: { conversions: rows.filter((r) => r.unit).map((r) => ({ unit: r.unit, factor: r.factor || null })) }, version: p.version });
                    toast(t("units.saved"), { tone: "ok" });
                    setRows(null);
                  } catch (err) {
                    setError(isConflictError(err) ? t("units.conflict") : errorText(err));
                  }
                }}
              >
                {t("units.save")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}

function PlanSection({ packings }: { packings: PackingRead[] }) {
  const t = useT("products");
  const issueText = useIssueText("products");
  const lt = useLooseT("products");
  const [packingId, setPackingId] = useState(packings.find((k) => k.is_default)?.id ?? packings[0].id);
  const [qty, setQty] = useState("");
  const packing = packings.find((k) => k.id === packingId) ?? packings[0];
  const result = qty ? planPacking(specOf(packing), qty) : null;
  return (
    <Section id="prd-plan" title={t("plan.title")} description={t("plan.subtitle")}>
      <div className="grid gap-4 px-4 py-4 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)] md:px-5">
        <div className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-ink-2">
            {t("plan.packing")}
            <select value={packing.id} onChange={(e) => setPackingId(e.target.value)} className="h-9 rounded-control border border-control bg-panel px-2.5 text-[13.5px] text-ink max-md:h-11">
              {packings.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.name}
                </option>
              ))}
            </select>
          </label>
          <NumberInput label={t("plan.quantity", { unit: packing.quantity_unit })} value={qty} onChange={setQty} scale={6} min="0" suffix={<span className="text-[12px] text-ink-4">{packing.quantity_unit}</span>} />
        </div>
        <div aria-live="polite" className="min-w-0">
          {!result ? (
            <p className="m-0 text-[13px] text-ink-4">{t("plan.hint")}</p>
          ) : !result.ok ? (
            <p role="alert" className="m-0 text-[13px] text-block-ink">
              {issueText(result.issue)}
            </p>
          ) : (
            <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-3">
              <PlanFact label={t("plan.packages")} value={String(result.plan.packages)} note={result.plan.last_package_quantity ? t("plan.lastPart", { qty: result.plan.last_package_quantity, unit: packing.quantity_unit }) : undefined} />
              <PlanFact label={t("plan.net")} value={result.plan.net_weight ? `${result.plan.net_weight} ${result.plan.weight_unit ?? ""}` : "—"} />
              <PlanFact label={t("plan.gross")} value={result.plan.gross_weight ? `${result.plan.gross_weight} ${result.plan.weight_unit ?? ""}` : "—"} />
              <PlanFact label={t("plan.volume")} value={result.plan.volume_cbm ? `${result.plan.volume_cbm} m³` : "—"} />
              <PlanFact label={t("plan.pallets")} value={result.plan.pallets != null ? String(result.plan.pallets) : "—"} />
              <PlanFact label={t("plan.containers")} value={Object.keys(result.plan.containers).length ? Object.entries(result.plan.containers).map(([k, n]) => `${n} × ${k}`).join(" · ") : lt("plan.noContainers")} />
            </dl>
          )}
        </div>
      </div>
    </Section>
  );
}

function PlanFact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-control bg-subtle px-3 py-2">
      <dt className="text-[12px] text-ink-4">{label}</dt>
      <dd className="mono tabular m-0 truncate text-[14px] font-medium text-ink">{value}</dd>
      {note && <dd className="m-0 text-[11.5px] text-ink-4">{note}</dd>}
    </div>
  );
}
