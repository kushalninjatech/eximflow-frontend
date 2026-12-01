"use client";

// TPL-01 Document templates: one row per document type, the template in use, variants by buyer and language.
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { copyOfBuiltin, templateRows, type BuiltinTemplate, type DocType } from "@/lib/api/document-templates";
import { useBuiltinTemplates, useCreateDocumentTemplate, useDocumentTemplates } from "@/lib/api/document-templates/hooks";
import { Button, Pill } from "@/components/ui";
import { IconChevronRight, IconDoc } from "@/components/ui/icons";
import { Panel, QueryGate, ReadOnlyNote, SettingsPage, useHas, useRun, useSettingsT, StatusLabel } from "../kit";

export const docTypeSlug = (t: DocType) => t.toLowerCase().replace(/_/g, "-");
export const docTypeFromSlug = (s: string) => s.toUpperCase().replace(/-/g, "_") as DocType;

export function TemplatesScreen() {
  const { t, tx } = useSettingsT();
  const has = useHas();
  const canEdit = has("settings:manage");
  const q = useDocumentTemplates();
  const builtins = useBuiltinTemplates();
  const create = useCreateDocumentTemplate();
  const run = useRun();
  const router = useRouter();
  const rows = useMemo(() => templateRows(q.data ?? [], builtins.data ?? []), [q.data, builtins.data]);
  const customise = async (b: BuiltinTemplate) => {
    const created = await run(() => create.mutateAsync(copyOfBuiltin(b, t("templates.copyName", { name: tx(`templates.types.${b.document_type_code}`) }))), { success: t("templates.copied") });
    if (created) router.push(`/settings/templates/${docTypeSlug(b.document_type_code)}?id=${created.id}`);
  };
  return (
    <SettingsPage screen="TPL-01" title={t("sections.templates.label")} description={t("templates.intro")}>
      {!canEdit && <ReadOnlyNote>{t("templates.readOnly")}</ReadOnlyNote>}
      <QueryGate query={{ isPending: q.isPending || builtins.isPending, error: q.error ?? builtins.error, refetch: () => (q.refetch(), builtins.refetch()) }} skeleton={<div className="skeleton h-[480px] rounded-card" />}>
        {() => (
          <Panel className="overflow-hidden">
            <ul className="m-0 list-none divide-y divide-hairline p-0">
              {rows.map((r) => (
                <li key={r.type} className="flex flex-wrap items-center gap-3 px-4 py-3 md:flex-nowrap">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3">
                    <IconDoc size={15} />
                  </span>
                  <Link href={`/settings/templates/${docTypeSlug(r.type)}`} className="group min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-medium text-ink group-hover:underline">{tx(`templates.types.${r.type}`)}</span>
                    <span className="flex flex-wrap items-center gap-x-2 text-[12px] text-ink-4">
                      {r.active ? (
                        <StatusLabel tone="ok" className="text-[12px]">
                          {t("templates.usingCustom", { name: r.active.name })}
                        </StatusLabel>
                      ) : (
                        <span>{t("templates.usingBuiltin")}</span>
                      )}
                      {r.variants.length > 0 && <span>· {t("templates.variants", { count: r.variants.length })}</span>}
                    </span>
                  </Link>
                  <div className="flex shrink-0 items-center gap-2">
                    {[...new Set([r.active?.locale, ...r.variants.map((v) => v.locale)].filter(Boolean))].map((l) => (
                      <Pill key={l} className="mono">
                        {l}
                      </Pill>
                    ))}
                    {canEdit && !r.active && r.builtin && (
                      <Button size="sm" variant="secondary" loading={create.isPending && create.variables?.document_type_code === r.type} onClick={() => customise(r.builtin!)}>
                        {t("templates.customise")}
                      </Button>
                    )}
                    <Link href={`/settings/templates/${docTypeSlug(r.type)}`} aria-label={t("templates.open", { name: tx(`templates.types.${r.type}`) })} className="flex size-8 items-center justify-center rounded-control text-ink-4 hover:bg-subtle hover:text-ink max-md:size-11">
                      <IconChevronRight size={14} className="rtl:-scale-x-100" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          </Panel>
        )}
      </QueryGate>
    </SettingsPage>
  );
}
