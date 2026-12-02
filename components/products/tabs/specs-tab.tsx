"use client";

// PRD-03e Specifications (P1) with PRD-06 Specification parameter dialog
import { useState } from "react";
import { ConfirmDialog, Button, Dialog, IconEdit, IconPlus, IconTrash, NumberInput, Skeleton, TextInput, useToast } from "@/components/ui";
import { useT } from "@/lib/i18n";
import type { ProductDetail, ProductSpec, ProductSpecWrite } from "@/lib/api/products";
import { useCreateSpec, useDeleteSpec, useProductSpecs, useUpdateSpec } from "@/lib/api/products/hooks";
import { Section, useApiErrorText, useApiFieldErrors, type IssueLike, useIssueText } from "../shared";

/** The dialog's checks (mirror the mock's, PRD-06): a parameter, a limit, and max not below min. */
export function checkSpecDraft(s: { parameter: string; min_value: string; max_value: string; text_limit: string }): IssueLike[] {
  const out: IssueLike[] = [];
  if (!s.parameter.trim()) out.push({ code: "parameter_required", field: "parameter" });
  if (!s.min_value && !s.max_value && !s.text_limit.trim()) out.push({ code: "limit_required", field: "min_value" });
  if (s.min_value && s.max_value && Number(s.min_value) > Number(s.max_value)) out.push({ code: "limits_order", field: "max_value" });
  return out;
}

export function limitText(s: Pick<ProductSpec, "min_value" | "max_value" | "text_limit" | "unit">, t: (k: "specs.between" | "specs.atLeast" | "specs.atMost", p: Record<string, string>) => string): string {
  const u = s.unit ? ` ${s.unit}` : "";
  if (s.min_value && s.max_value) return t("specs.between", { min: s.min_value, max: s.max_value, unit: u });
  if (s.min_value) return t("specs.atLeast", { min: s.min_value, unit: u });
  if (s.max_value) return t("specs.atMost", { max: s.max_value, unit: u });
  return s.text_limit ?? "";
}

export function SpecsTab({ product: p, readOnly }: { product: ProductDetail; readOnly: boolean }) {
  const t = useT("products");
  const specs = useProductSpecs(p.id);
  const del = useDeleteSpec(p.id);
  const toast = useToast();
  const errorText = useApiErrorText("products");
  const [editing, setEditing] = useState<{ spec: ProductSpec | null } | null>(null);
  const [removing, setRemoving] = useState<ProductSpec | null>(null);
  const rows = specs.data ?? [];

  return (
    <Section
      id="prd-specs"
      title={t("specs.title")}
      description={t("specs.subtitle")}
      actions={
        !readOnly ? (
          <Button size="sm" variant="secondary" icon={<IconPlus size={14} />} onClick={() => setEditing({ spec: null })}>
            {t("specs.add")}
          </Button>
        ) : undefined
      }
    >
      {specs.isLoading ? (
        <div className="flex flex-col gap-2 p-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <div className="flex flex-col items-start gap-2 px-5 py-8">
          <p className="m-0 text-[14px] font-medium text-ink">{t("specs.emptyTitle")}</p>
          <p className="m-0 max-w-prose text-[13px] text-ink-4">{t("specs.emptyBody")}</p>
        </div>
      ) : (
        <ol className="m-0 list-none divide-y divide-line-soft p-0">
          {rows.map((s, i) => (
            <li key={s.id} className="grid grid-cols-[28px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 md:grid-cols-[28px_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] md:px-5">
              <span className="mono tabular text-[12px] text-ink-4">{i + 1}</span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-[13.5px] font-medium text-ink">{s.parameter}</span>
                <span className="truncate text-[12px] text-ink-4 md:hidden">
                  {limitText(s, t)} {s.method ? `· ${s.method}` : ""}
                </span>
              </span>
              <span className={`line-clamp-2 text-[13px] text-ink-2 max-md:hidden ${s.text_limit ? "" : "mono tabular"}`} title={limitText(s, t)}>{limitText(s, t)}</span>
              <span className="truncate text-[12.5px] text-ink-3 max-md:hidden">{s.method ?? "—"}</span>
              {!readOnly ? (
                <span className="flex items-center gap-0.5">
                  <button type="button" aria-label={t("specs.editOne", { name: s.parameter })} onClick={() => setEditing({ spec: s })} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-ink max-md:size-11">
                    <IconEdit size={14} />
                  </button>
                  <button type="button" aria-label={t("specs.removeOne", { name: s.parameter })} onClick={() => setRemoving(s)} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-block-ink max-md:size-11">
                    <IconTrash size={14} />
                  </button>
                </span>
              ) : (
                <span />
              )}
            </li>
          ))}
        </ol>
      )}
      {editing && <SpecDialog productId={p.id} spec={editing.spec} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title={t("specs.removeTitle", { name: removing?.parameter ?? "" })}
        confirmLabel={t("specs.removeConfirm")}
        tone="danger"
        busy={del.isPending}
        onConfirm={async () => {
          if (!removing) return;
          try {
            await del.mutateAsync({ specId: removing.id, version: removing.version });
            setRemoving(null);
          } catch (err) {
            toast(errorText(err), { tone: "block" });
          }
        }}
      >
        <p className="m-0 text-[13.5px] text-ink-2">{t("specs.removeBody")}</p>
      </ConfirmDialog>
    </Section>
  );
}

function SpecDialog({ productId, spec, onClose }: { productId: string; spec: ProductSpec | null; onClose: () => void }) {
  const t = useT("products");
  const issueText = useIssueText("products");
  const errorText = useApiErrorText("products");
  const fieldErrorsOf = useApiFieldErrors("products");
  const create = useCreateSpec(productId);
  const update = useUpdateSpec(productId);
  const [f, setF] = useState({ parameter: spec?.parameter ?? "", method: spec?.method ?? "", unit: spec?.unit ?? "", min_value: spec?.min_value ?? "", max_value: spec?.max_value ?? "", text_limit: spec?.text_limit ?? "" });
  const [submitted, setSubmitted] = useState(false);
  const [server, setServer] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const issues = checkSpecDraft(f);
  const errs: Record<string, string> = { ...Object.fromEntries(issues.map((i) => [i.field ?? "_", issueText(i)])), ...server };
  const show = (k: string) => (submitted ? errs[k] : undefined);
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  const submit = async () => {
    setSubmitted(true);
    setFormError(null);
    if (issues.length) return;
    const body: ProductSpecWrite = { parameter: f.parameter.trim(), method: f.method.trim() || null, unit: f.unit.trim() || null, min_value: f.min_value || null, max_value: f.max_value || null, text_limit: f.text_limit.trim() || null };
    try {
      if (spec) await update.mutateAsync({ specId: spec.id, body, version: spec.version });
      else await create.mutateAsync(body);
      onClose();
    } catch (err) {
      const fields = fieldErrorsOf(err);
      setServer(fields);
      if (!Object.keys(fields).length) setFormError(errorText(err));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={spec ? t("specs.editTitle") : t("specs.addTitle")}
      description={t("specs.dialogHint")}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("form.cancel")}
          </Button>
          <Button variant="primary" loading={create.isPending || update.isPending} onClick={() => void submit()}>
            {spec ? t("specs.save") : t("specs.create")}
          </Button>
        </>
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="grid gap-4 px-5 py-4 sm:grid-cols-2"
      >
        {formError && (
          <p role="alert" className="col-span-full m-0 text-[13px] text-block-ink">
            {formError}
          </p>
        )}
        <TextInput label={t("specs.parameter")} required value={f.parameter} onChange={(v) => set("parameter", v)} error={show("parameter")} placeholder={t("specs.parameterPlaceholder")} autoFocus className="sm:col-span-2" />
        <TextInput label={t("specs.method")} value={f.method} onChange={(v) => set("method", v)} placeholder={t("specs.methodPlaceholder")} optional />
        <TextInput label={t("specs.unit")} value={f.unit} onChange={(v) => set("unit", v)} placeholder="%" optional />
        <NumberInput label={t("specs.min")} value={f.min_value} onChange={(v) => set("min_value", v)} scale={6} error={show("min_value")} optional />
        <NumberInput label={t("specs.max")} value={f.max_value} onChange={(v) => set("max_value", v)} scale={6} error={show("max_value")} optional />
        <TextInput label={t("specs.textLimit")} value={f.text_limit} onChange={(v) => set("text_limit", v)} placeholder={t("specs.textLimitPlaceholder")} hint={t("specs.textLimitHint")} optional className="sm:col-span-2" />
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Dialog>
  );
}
