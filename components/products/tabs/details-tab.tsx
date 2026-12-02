"use client";

// PRD-03a Details
import { useState } from "react";
import { FieldList, InlineField, NotStated } from "@/components/patterns";
import { DraftWithAiButton } from "@/components/ai";
import { Button, IconPlus, IconTrash, TextInput, useToast, unitLabel } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { formatHs, normalizeCas, validateCas, type ProductDetail } from "@/lib/api/products";
import { useLooseT, useIssueText, Section } from "../shared";
import "../ai-fixtures";

interface Write {
  save: (patch: Partial<ProductDetail>) => Promise<unknown>;
}

export function DetailsTab({ product: p, write, readOnly }: { product: ProductDetail; write: Write; readOnly: boolean }) {
  const t = useT("products");
  const lt = useLooseT("products");
  const issueText = useIssueText("products");
  const toast = useToast();
  const save = (patch: Partial<ProductDetail>) => write.save(patch);

  return (
    <div className="grid gap-5 wide:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Section title={t("details.descriptions")} id="prd-descriptions">
        <div className="px-4 py-1 md:px-5">
          <FieldList>
            <InlineField label={t("fields.name")} value={p.name} display={p.name} field={{ type: "text", required: true, maxLength: 300 }} readOnly={readOnly} onSave={(v) => save({ name: v })} />
            <InlineField label={t("fields.description")} value={p.description ?? ""} display={p.description || <NotStated />} field={{ type: "textarea", maxLength: 2000 }} readOnly={readOnly} onSave={(v) => save({ description: v || null })} />
            <InlineField
              label={t("fields.customsDescription")}
              value={p.customs_description ?? ""}
              display={p.customs_description || <NotStated />}
              field={{ type: "textarea", maxLength: 2000, help: t("fields.customsDescriptionHint") }}
              readOnly={readOnly}
              onSave={(v) => save({ customs_description: v || null })}
            />
          </FieldList>
          {!readOnly && (
            <div className="flex justify-end pb-3 pt-1">
              <DraftWithAiButton
                formKind="product_customs_description"
                feature="document_drafting"
                size="sm"
                label={t("details.draftCustoms")}
                subject={{ type: "product", id: p.id }}
                current={{ name: p.name, technical_name: p.technical_name, grade: p.grade, hs_code: p.hs_code, customs_description: p.customs_description ?? "" }}
                onApply={async (values) => {
                  if (values.customs_description) {
                    await save({ customs_description: values.customs_description });
                    toast(t("details.customsApplied"), { tone: "ok" });
                  }
                }}
              />
            </div>
          )}
        </div>
      </Section>

      <Section title={t("details.identity")} id="prd-identity">
        <div className="px-4 py-1 md:px-5">
          <FieldList>
            <InlineField label={t("fields.sku")} value={p.sku} display={<span className="mono">{p.sku}</span>} />
            <InlineField label={t("fields.technicalName")} value={p.technical_name ?? ""} display={p.technical_name || <NotStated />} field={{ type: "text", maxLength: 300 }} readOnly={readOnly} onSave={(v) => save({ technical_name: v || null })} />
            <InlineField
              label={t("fields.cas")}
              value={p.cas_number ?? ""}
              display={p.cas_number ? <span className="mono">{p.cas_number}</span> : <NotStated />}
              field={{ type: "text", placeholder: "67-63-0", validate: (v) => { if (!v) return null; const r = validateCas(v); return r.ok ? null : issueText(r.issue); } }}
              readOnly={readOnly}
              onSave={(v) => save({ cas_number: v ? (normalizeCas(v) ?? v) : null })}
            />
            <InlineField label={t("fields.grade")} value={p.grade ?? ""} display={p.grade || <NotStated />} field={{ type: "text", maxLength: 120 }} readOnly={readOnly} onSave={(v) => save({ grade: v || null })} />
            <InlineField label={t("fields.category")} value={p.category} display={lt(`category.${p.category}`)} />
            <InlineField label={t("fields.hs")} value={p.hs_code ?? ""} display={p.hs_code ? <span className="mono">{formatHs(p.hs_code)}</span> : <NotStated />} />
            <InlineField label={t("fields.unit")} value={p.unit} display={<span>{unitLabel(p.unit)}{unitLabel(p.unit) !== p.unit && <span className="mono ms-1.5 text-[12px] text-ink-4">{p.unit}</span>}</span>} />
          </FieldList>
        </div>
      </Section>

      <AttributesSection product={p} readOnly={readOnly} save={save} />

      <Section title={t("details.images")} id="prd-images" description={t("details.imagesHint")}>
        {(p.images ?? []).length === 0 ? (
          <p className="m-0 px-4 py-5 text-[13px] text-ink-4 md:px-5">{t("details.noImages")}</p>
        ) : (
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-4 sm:grid-cols-3 md:px-5">
            {(p.images ?? []).map((img) => (
              <li key={img.file_link_id} className="flex flex-col gap-1.5 rounded-control border border-hairline bg-subtle p-2">
                <span aria-hidden="true" className="flex aspect-[4/3] items-center justify-center rounded-chip bg-sunken text-[11px] uppercase tracking-wide text-ink-4">
                  {img.mime_type.split("/")[1] ?? img.mime_type}
                </span>
                <span className="truncate text-[12.5px] text-ink-2" title={img.original_filename}>
                  {img.label ?? img.original_filename}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}

function AttributesSection({ product: p, readOnly, save }: { product: ProductDetail; readOnly: boolean; save: (patch: Partial<ProductDetail>) => Promise<unknown> }) {
  const t = useT("products");
  const initial = Object.entries(p.attributes ?? {}).map(([k, v]) => ({ k, v: v == null ? "" : String(v) }));
  const [rows, setRows] = useState<{ k: string; v: string }[] | null>(null);
  const [busy, setBusy] = useState(false);
  const editing = rows !== null;
  const dupes = new Set<string>();
  const seen = new Set<string>();
  for (const r of rows ?? []) {
    const key = r.k.trim().toLowerCase();
    if (key && seen.has(key)) dupes.add(key);
    seen.add(key);
  }
  return (
    <Section
      title={t("details.attributes")}
      id="prd-attributes"
      description={t("details.attributesHint")}
      actions={
        !readOnly && !editing ? (
          <Button size="sm" variant="secondary" onClick={() => setRows(initial.length ? initial : [{ k: "", v: "" }])}>
            {t("details.editAttributes")}
          </Button>
        ) : undefined
      }
    >
      {!editing ? (
        initial.length === 0 ? (
          <p className="m-0 px-4 py-5 text-[13px] text-ink-4 md:px-5">{t("details.noAttributes")}</p>
        ) : (
          <dl className="m-0 grid grid-cols-1 gap-x-6 gap-y-3 px-4 py-4 sm:grid-cols-2 md:px-5">
            {initial.map((r) => (
              <div key={r.k} className="flex min-w-0 flex-col gap-0.5">
                <dt className="text-[12px] text-ink-4">{r.k}</dt>
                <dd className="m-0 truncate text-[13.5px] text-ink">{r.v || <NotStated />}</dd>
              </div>
            ))}
          </dl>
        )
      ) : (
        <div className="flex flex-col gap-2 px-4 py-4 md:px-5">
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] items-start gap-2">
              <TextInput label={t("details.attrKey")} labelHidden placeholder={t("details.attrKey")} value={r.k} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, k: v } : x)))} error={dupes.has(r.k.trim().toLowerCase()) ? t("details.attrDuplicate") : undefined} />
              <TextInput label={t("details.attrValue")} labelHidden placeholder={t("details.attrValue")} value={r.v} onChange={(v) => setRows(rows.map((x, j) => (j === i ? { ...x, v } : x)))} />
              <button type="button" aria-label={t("details.attrRemove", { key: r.k || String(i + 1) })} onClick={() => setRows(rows.filter((_, j) => j !== i))} className="flex size-9 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-block-ink max-md:size-11">
                <IconTrash size={14} />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <Button size="sm" variant="dashed" icon={<IconPlus size={14} />} onClick={() => setRows([...rows, { k: "", v: "" }])}>
              {t("details.addAttribute")}
            </Button>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setRows(null)}>
                {t("form.cancel")}
              </Button>
              <Button
                size="sm"
                variant="primary"
                loading={busy}
                disabled={dupes.size > 0}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const attributes = Object.fromEntries(rows.filter((r) => r.k.trim()).map((r) => [r.k.trim(), r.v.trim()]));
                    const saved = await save({ attributes } as Partial<ProductDetail>);
                    if (saved) setRows(null);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {t("details.saveAttributes")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </Section>
  );
}
