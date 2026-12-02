"use client";

// PRD-03g Suppliers (P1)
import { useMe } from "@/lib/api/me";
import { useState } from "react";
import { DateText, HiddenForRole } from "@/components/patterns";
import { Button, Checkbox, ConfirmDialog, CurrencyPicker, DateInput, Dialog, IconEdit, IconPlus, IconTrash, NumberInput, PartyChip, PartyPicker, Pill, Skeleton, Textarea, useToast, unitLabel } from "@/components/ui";
import { formatDecimal } from "@/lib/format";
import { useT } from "@/lib/i18n";
import type { ProductDetail, ProductSupplier, ProductSupplierWrite } from "@/lib/api/products";
import { useAddProductSupplier, useProductSuppliers, useRemoveProductSupplier, useUpdateProductSupplier } from "@/lib/api/products/hooks";
import { Section, useApiErrorText, useApiFieldErrors, usePermSet } from "../shared";

export function SuppliersTab({ product: p, readOnly }: { product: ProductDetail; readOnly: boolean }) {
  const t = useT("products");
  const { perms } = usePermSet();
  const costs = perms.has("finance:read") || perms.has("trade:write");
  const suppliers = useProductSuppliers(p.id);
  const remove = useRemoveProductSupplier(p.id);
  const toast = useToast();
  const errorText = useApiErrorText("products");
  const [editing, setEditing] = useState<{ link: ProductSupplier | null } | null>(null);
  const [removing, setRemoving] = useState<ProductSupplier | null>(null);
  const rows = suppliers.data ?? [];

  return (
    <Section
      id="prd-suppliers"
      title={t("suppliers.title")}
      description={t("suppliers.subtitle")}
      actions={
        !readOnly ? (
          <Button size="sm" variant="secondary" icon={<IconPlus size={14} />} onClick={() => setEditing({ link: null })}>
            {t("suppliers.add")}
          </Button>
        ) : undefined
      }
    >
      {suppliers.isLoading ? (
        <div className="flex flex-col gap-2 p-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-start gap-2 px-5 py-8">
          <p className="m-0 text-[14px] font-medium text-ink">{t("suppliers.emptyTitle")}</p>
          <p className="m-0 max-w-prose text-[13px] text-ink-4">{t("suppliers.emptyBody")}</p>
        </div>
      ) : (
        <ul className="m-0 list-none divide-y divide-line-soft p-0">
          {rows.map((s) => (
            <li key={s.id} className="grid grid-cols-1 gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-center md:px-5">
              <span className="flex min-w-0 flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2">
                  <PartyChip name={s.supplier_name} country={s.supplier_country} href={`/parties/${s.supplier_id}`} outside />
                  {s.preferred && <Pill tone="ok">{t("suppliers.preferred")}</Pill>}
                </span>
                {s.notes && <span className="truncate text-[12px] text-ink-4">{s.notes}</span>}
              </span>
              <span className="flex flex-col">
                <span className="text-[12px] text-ink-4">{t("suppliers.lastPrice")}</span>
                {!costs ? (
                  <HiddenForRole />
                ) : s.last_price ? (
                  <span className="mono tabular text-[13.5px] text-ink">
                    {formatDecimal(s.last_price, Math.max(2, (s.last_price.split(".")[1] ?? "").replace(/0+$/, "").length))} <span className="text-ink-4">{s.currency}/{unitLabel(s.unit)}</span>
                  </span>
                ) : (
                  <span className="text-[13px] text-ink-4">—</span>
                )}
              </span>
              <span className="flex flex-col text-[12.5px] text-ink-3">
                <span>{s.lead_time_days != null ? t("suppliers.leadTimeValue", { days: s.lead_time_days }) : t("suppliers.noLeadTime")}</span>
                <span>{s.moq ? t("suppliers.moqValue", { moq: s.moq, unit: unitLabel(s.unit) }) : t("suppliers.noMoq")}</span>
                {s.approved_on && (
                  <span className="text-ink-4">
                    {t("suppliers.approvedOn")} <DateText value={s.approved_on} />
                  </span>
                )}
              </span>
              {!readOnly ? (
                <span className="flex items-center gap-0.5 justify-self-end">
                  <button type="button" aria-label={t("suppliers.editOne", { name: s.supplier_name })} onClick={() => setEditing({ link: s })} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-ink max-md:size-11">
                    <IconEdit size={14} />
                  </button>
                  <button type="button" aria-label={t("suppliers.removeOne", { name: s.supplier_name })} onClick={() => setRemoving(s)} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-block-ink max-md:size-11">
                    <IconTrash size={14} />
                  </button>
                </span>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ul>
      )}
      {editing && <SupplierDialog product={p} link={editing.link} costs={costs} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t("suppliers.removeTitle", { name: removing?.supplier_name ?? "" })}
        confirmLabel={t("suppliers.removeConfirm")}
        tone="danger"
        busy={remove.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await remove.mutateAsync({ linkId: removing.id, version: removing.version });
            setRemoving(null);
          } catch (err) {
            toast(errorText(err), { tone: "block" });
          }
        }}
      >
        <p className="m-0 text-[13.5px] text-ink-2">{t("suppliers.removeBody")}</p>
      </ConfirmDialog>
    </Section>
  );
}

function SupplierDialog({ product: p, link, costs, onClose }: { product: ProductDetail; link: ProductSupplier | null; costs: boolean; onClose: () => void }) {
  const t = useT("products");
  const errorText = useApiErrorText("products");
  const fieldErrorsOf = useApiFieldErrors("products");
  const add = useAddProductSupplier(p.id);
  const update = useUpdateProductSupplier(p.id);
  const me = useMe();
  const [f, setF] = useState({
    supplier_id: link?.supplier_id ?? "",
    last_price: link?.last_price ?? "",
    // A new link starts in the workspace's currency; the person changes it for a foreign supplier.
    currency: link?.currency ?? me.data?.tenant.base_currency ?? "",
    lead_time_days: link?.lead_time_days != null ? String(link.lead_time_days) : "",
    moq: link?.moq ?? "",
    preferred: link?.preferred ?? false,
    approved_on: link?.approved_on ?? "",
    notes: link?.notes ?? "",
  });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const local: Record<string, string> = {};
  if (!f.supplier_id) local.supplier_id = t("suppliers.supplierRequired");
  if (f.last_price && !f.currency) local.currency = t("suppliers.currencyRequired");

  const submit = async () => {
    setErrs(local);
    setFormError(null);
    if (Object.keys(local).length) return;
    const body: ProductSupplierWrite = {
      supplier_id: f.supplier_id,
      ...(costs ? { last_price: f.last_price || null, currency: f.currency || null } : {}),
      lead_time_days: f.lead_time_days ? Number(f.lead_time_days) : null,
      moq: f.moq || null,
      preferred: f.preferred,
      approved_on: f.approved_on || null,
      notes: f.notes || null,
    };
    try {
      if (link) await update.mutateAsync({ linkId: link.id, body, version: link.version });
      else await add.mutateAsync(body);
      onClose();
    } catch (err) {
      const fields = fieldErrorsOf(err);
      setErrs(fields);
      if (!Object.keys(fields).length) setFormError(errorText(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={link ? t("suppliers.editTitle", { name: link.supplier_name }) : t("suppliers.addTitle")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("form.cancel")}
          </Button>
          <Button variant="primary" loading={add.isPending || update.isPending} onClick={() => void submit()}>
            {link ? t("suppliers.save") : t("suppliers.create")}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
        {formError && (
          <p role="alert" className="col-span-full m-0 text-[13px] text-block-ink">
            {formError}
          </p>
        )}
        {link ? (
          <div className="col-span-full">
            <PartyChip name={link.supplier_name} country={link.supplier_country} />
          </div>
        ) : (
          <PartyPicker label={t("suppliers.supplier")} required role="supplier" value={f.supplier_id} onChange={(v) => set("supplier_id", v)} error={errs.supplier_id} className="sm:col-span-2" />
        )}
        <NumberInput label={t("suppliers.lastPriceUnit", { unit: unitLabel(p.unit) })} value={f.last_price} onChange={(v) => set("last_price", v)} scale={4} min="0" error={errs.last_price} hidden={!costs} optional />
        <CurrencyPicker label={t("suppliers.currency")} value={f.currency} onChange={(v) => set("currency", v)} error={errs.currency} hidden={!costs} />
        <NumberInput label={t("suppliers.leadTime")} value={f.lead_time_days} onChange={(v) => set("lead_time_days", v)} scale={0} min="0" suffix={<span className="text-[12px] text-ink-4">{t("suppliers.days")}</span>} error={errs.lead_time_days} optional />
        <NumberInput label={t("suppliers.moq")} value={f.moq} onChange={(v) => set("moq", v)} scale={3} min="0" suffix={<span className="text-[12px] text-ink-4">{unitLabel(p.unit)}</span>} error={errs.moq} optional />
        <DateInput label={t("suppliers.approvedOn")} value={f.approved_on} onChange={(v) => set("approved_on", v ?? "")} optional />
        <div className="flex items-end pb-1">
          <Checkbox checked={f.preferred} onChange={(v) => set("preferred", v)} label={t("suppliers.makePreferred")} description={t("suppliers.preferredHint")} />
        </div>
        <Textarea label={t("suppliers.notes")} value={f.notes} onChange={(v) => set("notes", v)} maxLength={500} optional className="sm:col-span-2" />
      </div>
    </Dialog>
  );
}
