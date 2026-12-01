"use client";

// TPL-02 Template editor: settings and source on the left, a live preview on the right (phones switch between them).
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { copyOfBuiltin, parseLetterhead, sourceProblem, type DocType, type DocumentTemplate, type BuiltinTemplate } from "@/lib/api/document-templates";
import { useArchiveDocumentTemplate, useBuiltinTemplates, useCreateDocumentTemplate, useDocumentTemplates, useRestoreDocumentTemplate, useTemplatePreview, useUpdateDocumentTemplate } from "@/lib/api/document-templates/hooks";
import { useWorkspace } from "@/lib/api/workspace/hooks";
import { isConflictError } from "@/lib/api/core/errors";
import { useErrorText } from "@/lib/i18n/errors";
import { useDebounced, usePhone } from "@/components/patterns";
import { Button, ConfirmDialog, Pill, Segmented, Switch, TextInput, Textarea, Callout } from "@/components/ui";
import { IconPlus } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { useUnsavedWork } from "@/components/shell/system-banners";
import { useBreadcrumb } from "@/components/shell/shell-context";
import { Panel, PanelHead, QueryGate, ReadOnlyNote, SettingsPage, useHas, useRun, useSettingsT } from "../kit";
import { docTypeFromSlug, docTypeSlug } from "./templates-screen";

export function TemplateEditorScreen({ type: slug }: { type: string }) {
  const { t, tx } = useSettingsT();
  const type = docTypeFromSlug(slug);
  const has = useHas();
  const canEdit = has("settings:manage");
  const params = useSearchParams();
  const router = useRouter();
  const list = useDocumentTemplates({ type });
  const builtins = useBuiltinTemplates();
  const create = useCreateDocumentTemplate();
  const restore = useRestoreDocumentTemplate();
  const run = useRun();
  const mine = useMemo(() => [...(list.data ?? [])].sort((a, b) => Number(!!a.archived_at) - Number(!!b.archived_at) || Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name)), [list.data]);
  const builtin = (builtins.data ?? []).find((b) => b.document_type_code === type);
  const id = params.get("id");
  const selected = mine.find((m) => m.id === id) ?? (id ? null : (mine.find((m) => !m.archived_at && m.is_default) ?? null));
  const select = (tid: string | null) => router.replace(`/settings/templates/${docTypeSlug(type)}${tid ? `?id=${tid}` : ""}`, { scroll: false });
  const label = tx(`templates.types.${type}`);
  useBreadcrumb(label);
  const copy = async (b: BuiltinTemplate) => {
    const c = await run(() => create.mutateAsync(copyOfBuiltin(b, t("templates.copyName", { name: label }))), { success: t("templates.copied") });
    if (c) select(c.id);
  };

  return (
    <SettingsPage screen="TPL-02" title={label} description={t("templates.editorIntro")} rail={false} width="full">
      {!canEdit && <ReadOnlyNote>{t("templates.readOnly")}</ReadOnlyNote>}
      <QueryGate query={{ isPending: list.isPending || builtins.isPending, error: list.error ?? builtins.error, refetch: () => (list.refetch(), builtins.refetch()) }} skeleton={<div className="skeleton h-[560px] rounded-card" />}>
        {() => (
          <div className="grid min-w-0 gap-5 xl:grid-cols-[260px_minmax(0,1fr)]">
            <nav aria-label={t("templates.variantsLabel")} className="flex min-w-0 flex-col gap-2">
              <button type="button" onClick={() => select(null)} aria-current={!selected ? "true" : undefined} className={cn("rounded-card border px-3 py-2.5 text-start transition-colors", !selected ? "border-action/40 bg-action-tint" : "border-hairline bg-panel hover:bg-subtle")}>
                <span className="block text-[13px] font-medium text-ink">{t("templates.builtin")}</span>
                <span className="block text-[12px] text-ink-4">{mine.some((m) => m.is_default && m.is_active && !m.archived_at) ? t("templates.builtinFallback") : t("templates.builtinInUse")}</span>
              </button>
              {mine.map((m) => (
                <button key={m.id} type="button" onClick={() => select(m.id)} aria-current={selected?.id === m.id ? "true" : undefined} className={cn("rounded-card border px-3 py-2.5 text-start transition-colors", selected?.id === m.id ? "border-action/40 bg-action-tint" : "border-hairline bg-panel hover:bg-subtle", m.archived_at && "opacity-60")}>
                  <span className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-medium text-ink">{m.name}</span>
                    <span className="mono text-[11px] text-ink-3">{m.locale}</span>
                  </span>
                  <span className="mt-1 flex flex-wrap gap-1">
                    {m.archived_at ? <Pill>{t("common.archived")}</Pill> : m.is_default ? <Pill tone="ok">{t("templates.default")}</Pill> : null}
                    {!m.is_active && !m.archived_at && <Pill>{t("templates.inactive")}</Pill>}
                    {m.variant !== "custom" && m.variant !== "default" && <Pill>{m.variant}</Pill>}
                  </span>
                </button>
              ))}
              {canEdit && builtin && (
                <Button variant="dashed" size="sm" icon={<IconPlus size={13} />} onClick={() => copy(builtin)} loading={create.isPending}>
                  {t("templates.newVariant")}
                </Button>
              )}
            </nav>
            {selected ? (
              selected.archived_at ? (
                <Panel className="flex flex-col items-start gap-3 p-5">
                  <p className="m-0 text-[13.5px] text-ink-2">{t("templates.archivedBody", { name: selected.name })}</p>
                  {canEdit && (
                    <Button variant="secondary" loading={restore.isPending} onClick={() => run(() => restore.mutateAsync(selected), { success: t("common.restoredToast", { name: selected.name }) })}>
                      {t("common.restore")}
                    </Button>
                  )}
                </Panel>
              ) : (
                <Editor key={`${selected.id}:${selected.version}`} template={selected} canEdit={canEdit} onArchived={() => select(null)} />
              )
            ) : builtin ? (
              <BuiltinView builtin={builtin} canEdit={canEdit} onCopy={() => copy(builtin)} busy={create.isPending} />
            ) : (
              <Panel className="p-5 text-[13px] text-ink-4">{t("templates.noBuiltin")}</Panel>
            )}
          </div>
        )}
      </QueryGate>
    </SettingsPage>
  );
}

function SplitView({ form, preview }: { form: React.ReactNode; preview: React.ReactNode }) {
  const { t } = useSettingsT();
  const phone = usePhone();
  const [pane, setPane] = useState<"form" | "preview">("form");
  if (phone)
    return (
      <div className="flex flex-col gap-3">
        <Segmented label={t("templates.paneLabel")} value={pane} onChange={setPane} items={[{ key: "form", label: t("templates.paneForm") }, { key: "preview", label: t("templates.panePreview") }]} className="self-start" />
        {pane === "form" ? form : preview}
      </div>
    );
  return <div className="grid min-w-0 gap-5 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] wide:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">{form}{preview}</div>;
}

function Preview({ type, source, letterhead }: { type: DocType; source: string; letterhead: string[] }) {
  const { t } = useSettingsT();
  const lh = letterhead.join("\n");
  const request = useMemo(() => (source && !sourceProblem(source) ? { document_type_code: type, source, letterhead_lines: lh ? lh.split("\n") : [] } : null), [type, source, lh]);
  const body = useDebounced(request, 500);
  const q = useTemplatePreview(body);
  return (
    <Panel className="flex min-h-[560px] flex-col overflow-hidden">
      <PanelHead title={t("templates.preview")} meta={q.isFetching ? t("templates.rendering") : t("templates.previewMeta")} />
      {q.error ? (
        <div className="p-4">
          <Callout tone="block">{t("templates.previewError")}</Callout>
        </div>
      ) : (
        <div className="flex-1 bg-sunken p-3">
          {q.data ? <iframe title={t("templates.preview")} sandbox="" srcDoc={q.data} className="h-full min-h-[520px] w-full rounded-control border border-hairline bg-paper" /> : <div className="skeleton h-full min-h-[520px] rounded-control" />}
        </div>
      )}
    </Panel>
  );
}

function BuiltinView({ builtin, canEdit, onCopy, busy }: { builtin: BuiltinTemplate; canEdit: boolean; onCopy: () => void; busy: boolean }) {
  const { t } = useSettingsT();
  const ws = useWorkspace();
  return (
    <SplitView
      form={
        <Panel className="flex flex-col">
          <PanelHead
            title={builtin.name}
            meta={t("templates.builtinMeta", { locale: builtin.locale })}
            actions={
              canEdit ? (
                <Button size="sm" variant="primary" onClick={onCopy} loading={busy}>
                  {t("templates.copyAndEdit")}
                </Button>
              ) : null
            }
          />
          <pre className="mono m-0 max-h-[600px] overflow-auto whitespace-pre-wrap break-words p-4 text-[12px] leading-[18px] text-ink-2">{builtin.source}</pre>
        </Panel>
      }
      preview={<Preview type={builtin.document_type_code} source={builtin.source} letterhead={[ws.data?.legal_name ?? ws.data?.name ?? ""].filter(Boolean)} />}
    />
  );
}

function Editor({ template, canEdit, onArchived }: { template: DocumentTemplate; canEdit: boolean; onArchived: () => void }) {
  const { t } = useSettingsT();
  const update = useUpdateDocumentTemplate();
  const archive = useArchiveDocumentTemplate();
  const run = useRun();
  const errorText = useErrorText();
  const [v, setV] = useState({ name: template.name, description: template.description ?? "", letterhead: template.letterhead_lines.join("\n"), source: template.source, is_default: template.is_default, is_active: template.is_active });
  const [error, setError] = useState<string | null>(null);
  const [archiving, setArchiving] = useState(false);
  const lh = parseLetterhead(v.letterhead);
  const problem = sourceProblem(v.source);
  const dirty = v.name !== template.name || v.description !== (template.description ?? "") || v.letterhead !== template.letterhead_lines.join("\n") || v.source !== template.source || v.is_default !== template.is_default || v.is_active !== template.is_active;
  useUnsavedWork(`template-${template.id}`, dirty ? v : null);
  const nameError = !v.name.trim() ? t("templates.errors.name") : null;
  const save = async () => {
    if (nameError || problem || lh.error) return;
    setError(null);
    try {
      await update.mutateAsync({ template, patch: { name: v.name.trim(), description: v.description.trim() || null, letterhead_lines: lh.lines, source: v.source, is_default: v.is_default, is_active: v.is_active } });
      await run(async () => undefined, { success: t("templates.saved") });
    } catch (err) {
      setError(isConflictError(err) ? t("templates.conflict") : errorText(err));
    }
  };
  return (
    <>
      <SplitView
        form={
          <Panel className="flex flex-col">
            <PanelHead
              title={template.name}
              meta={t("templates.editorMeta", { locale: template.locale, variant: template.variant })}
              actions={
                canEdit ? (
                  <Button size="sm" variant="ghost" onClick={() => setArchiving(true)}>
                    {t("common.archive")}
                  </Button>
                ) : null
              }
            />
            <form
              noValidate
              className="flex flex-col gap-4 p-4"
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void save();
                }
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <TextInput label={t("templates.fields.name")} value={v.name} onChange={(name) => setV((x) => ({ ...x, name }))} error={nameError} disabled={!canEdit} />
                <TextInput label={t("templates.fields.description")} value={v.description} onChange={(description) => setV((x) => ({ ...x, description }))} disabled={!canEdit} placeholder={t("templates.placeholders.description")} />
              </div>
              <Textarea label={t("templates.fields.letterhead")} value={v.letterhead} onChange={(letterhead) => setV((x) => ({ ...x, letterhead }))} rows={3} error={lh.error ? t("templates.errors.letterhead") : undefined} hint={t("templates.help.letterhead")} disabled={!canEdit} />
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <Switch checked={v.is_default} onChange={(is_default) => setV((x) => ({ ...x, is_default }))} label={t("templates.fields.default")} description={t("templates.help.default", { locale: template.locale })} disabled={!canEdit} />
                <Switch checked={v.is_active} onChange={(is_active) => setV((x) => ({ ...x, is_active }))} label={t("templates.fields.active")} description={t("templates.help.active")} disabled={!canEdit} />
              </div>
              <Textarea label={t("templates.fields.source")} value={v.source} onChange={(source) => setV((x) => ({ ...x, source }))} rows={18} className="[&_textarea]:font-mono [&_textarea]:text-[12px]" error={problem ? t("templates.errors.source") : undefined} hint={problem ? undefined : t("templates.help.source")} disabled={!canEdit} spellCheck={false} />
              {problem && <p className="m-0 -mt-2 font-mono text-[12px] text-block-ink">{problem}</p>}
              {error && (
                <p role="alert" className="m-0 text-[12.5px] text-block-ink">
                  {error}
                </p>
              )}
              {canEdit && (
                <div className="flex items-center justify-end gap-2">
                  {dirty && (
                    <Button variant="secondary" onClick={() => setV({ name: template.name, description: template.description ?? "", letterhead: template.letterhead_lines.join("\n"), source: template.source, is_default: template.is_default, is_active: template.is_active })}>
                      {t("common.discard")}
                    </Button>
                  )}
                  <Button type="submit" variant="primary" disabled={!dirty || !!problem || !!nameError} loading={update.isPending}>
                    {t("templates.save")}
                  </Button>
                </div>
              )}
            </form>
          </Panel>
        }
        preview={<Preview type={template.document_type_code} source={v.source} letterhead={lh.lines} />}
      />
      <ConfirmDialog
        open={archiving}
        onClose={() => setArchiving(false)}
        tone="danger"
        title={t("templates.archiveTitle", { name: template.name })}
        confirmLabel={t("templates.archiveConfirm")}
        onConfirm={async () => {
          setArchiving(false);
          const ok = await run(() => archive.mutateAsync(template), { success: t("common.archivedToast", { name: template.name }) });
          if (ok !== undefined) onArchived();
        }}
      >
        {template.is_default ? t("templates.archiveDefault") : t("templates.archiveBody")}
      </ConfirmDialog>
    </>
  );
}

