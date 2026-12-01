"use client";

// MSG-02 Message templates: email and WhatsApp wording with merge fields, a live preview and a real-record check.
import { useMemo, useRef, useState } from "react";
import { PURPOSE_SUBJECT, renderLocal, SAMPLE_VALUES, unfillableFields, unknownFields, validateMessageTemplate, type MessageChannel, type MessagePurpose, type MessageTemplate, type MessageTemplateCreate } from "@/lib/api/message-templates";
import { useArchiveMessageTemplate, useCreateMessageTemplate, useMergeFields, useMessageTemplates, useRenderedTemplate, useUpdateMessageTemplate } from "@/lib/api/message-templates/hooks";
import type { SubjectType } from "@/lib/api/core/keys";
import { useErrorText } from "@/lib/i18n/errors";
import { Button, Callout, ConfirmDialog, Drawer, DropdownMenu, EmptyState, Pill, RecordPicker, Select, Switch, TextInput, Textarea } from "@/components/ui";
import { IconPlus, IconMail, IconChat, IconChevronDown } from "@/components/ui/icons";
import { cn } from "@/lib/cn";
import { DrawerBody, Eyebrow, Panel, QueryGate, ReadOnlyNote, SettingsPage, useHas, useRun, useSettingsT } from "../kit";

const PURPOSES: MessagePurpose[] = ["quote_cover", "si_to_forwarder", "shipment_advice", "payment_reminder", "document_cover", "general"];

export function MessageTemplatesScreen() {
  const { t, tx } = useSettingsT();
  const has = useHas();
  const canEdit = has("settings:manage");
  const [archived, setArchived] = useState(false);
  const q = useMessageTemplates(archived ? { include_archived: true } : {});
  const archive = useArchiveMessageTemplate();
  const run = useRun();
  const [editing, setEditing] = useState<MessageTemplate | "new" | null>(null);
  const [archiving, setArchiving] = useState<MessageTemplate | null>(null);
  const groups = useMemo(() => PURPOSES.map((p) => ({ purpose: p, items: (q.data ?? []).filter((x) => x.purpose === p).sort((a, b) => a.name.localeCompare(b.name)) })).filter((g) => g.items.length), [q.data]);
  return (
    <SettingsPage
      screen="MSG-02"
      title={t("sections.message-templates.label")}
      description={t("messages.intro")}
      actions={
        canEdit ? (
          <Button variant="primary" size="sm" icon={<IconPlus size={13} />} onClick={() => setEditing("new")}>
            {t("messages.new")}
          </Button>
        ) : null
      }
    >
      {!canEdit && <ReadOnlyNote>{t("messages.readOnly")}</ReadOnlyNote>}
      <div className="flex justify-end">
        <Switch size="sm" checked={archived} onChange={setArchived} label={t("common.showArchived")} />
      </div>
      <QueryGate query={q} skeleton={<div className="skeleton h-[360px] rounded-card" />}>
        {() =>
          groups.length === 0 ? (
            <Panel>
              <EmptyState title={t("messages.empty.title")} drawing="inbox" action={canEdit ? <Button size="sm" variant="primary" onClick={() => setEditing("new")}>{t("messages.new")}</Button> : undefined}>
                {t("messages.empty.body")}
              </EmptyState>
            </Panel>
          ) : (
            groups.map((g) => (
              <section key={g.purpose} aria-labelledby={`p-${g.purpose}`} className="flex flex-col gap-2">
                <h2 id={`p-${g.purpose}`} className="eyebrow m-0 text-ink-4">
                  {tx(`messages.purposes.${g.purpose}`)}
                </h2>
                <Panel className="overflow-hidden">
                  <ul className="m-0 list-none divide-y divide-hairline p-0">
                    {g.items.map((m) => (
                      <li key={m.id} className={cn("flex items-center gap-3 px-4 py-3", m.archived_at && "opacity-60")}>
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-control bg-subtle text-ink-3">{m.channel === "email" ? <IconMail size={14} /> : <IconChat size={14} />}</span>
                        <button type="button" disabled={!canEdit || !!m.archived_at} onClick={() => setEditing(m)} className="min-w-0 flex-1 text-start disabled:cursor-default">
                          <span className="block truncate text-[13.5px] font-medium text-ink">{m.name}</span>
                          <span className="block truncate text-[12px] text-ink-4">{m.subject_template ?? m.body_template.split("\n")[0]}</span>
                        </button>
                        <Pill className="mono">{m.locale}</Pill>
                        <Pill>{tx(`messages.channels.${m.channel}`)}</Pill>
                        {m.archived_at ? (
                          <Pill>{t("common.archived")}</Pill>
                        ) : (
                          canEdit && (
                            <Button size="sm" variant="ghost" onClick={() => setArchiving(m)} aria-label={t("messages.archiveNamed", { name: m.name })}>
                              {t("common.archive")}
                            </Button>
                          )
                        )}
                      </li>
                    ))}
                  </ul>
                </Panel>
              </section>
            ))
          )
        }
      </QueryGate>
      <Drawer open={!!editing} onClose={() => setEditing(null)} title={editing && editing !== "new" ? t("messages.editTitle", { name: editing.name }) : t("messages.new")} description={t("messages.drawerBody")} size="lg">
        {editing && (
          <DrawerBody>
            <MessageForm key={editing === "new" ? "new" : editing.id} template={editing === "new" ? null : editing} onDone={() => setEditing(null)} />
          </DrawerBody>
        )}
      </Drawer>
      <ConfirmDialog
        open={!!archiving}
        onClose={() => setArchiving(null)}
        tone="danger"
        title={t("messages.archiveTitle", { name: archiving?.name ?? "" })}
        confirmLabel={t("messages.archiveConfirm")}
        onConfirm={async () => {
          const m = archiving!;
          setArchiving(null);
          await run(() => archive.mutateAsync(m), { success: t("common.archivedToast", { name: m.name }) });
        }}
      >
        {t("messages.archiveBody")}
      </ConfirmDialog>
    </SettingsPage>
  );
}

type Draft = Required<Pick<MessageTemplateCreate, "name" | "purpose" | "channel" | "locale" | "body_template">> & { subject_template: string; description: string; whatsapp_template_name: string; whatsapp_language: string; whatsapp_parameters: string };

function MessageForm({ template, onDone }: { template: MessageTemplate | null; onDone: () => void }) {
  const { t, tx } = useSettingsT();
  const fields = useMergeFields();
  const create = useCreateMessageTemplate();
  const update = useUpdateMessageTemplate();
  const errorText = useErrorText();
  const body = useRef<HTMLTextAreaElement>(null);
  const [v, setV] = useState<Draft>(() => ({
    name: template?.name ?? "",
    purpose: template?.purpose ?? "shipment_advice",
    channel: template?.channel ?? "email",
    locale: template?.locale ?? "en",
    subject_template: template?.subject_template ?? "",
    body_template: template?.body_template ?? "",
    description: template?.description ?? "",
    whatsapp_template_name: template?.whatsapp_template_name ?? "",
    whatsapp_language: template?.whatsapp_language ?? "",
    whatsapp_parameters: (template?.whatsapp_parameters ?? []).join(", "),
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [record, setRecord] = useState("");
  const subject: SubjectType | null = (PURPOSE_SUBJECT[v.purpose] as SubjectType | null) ?? null;
  const set = (patch: Partial<Draft>) => setV((x) => ({ ...x, ...patch }));
  const source = `${v.subject_template}\n${v.body_template}`;
  const unknown = unknownFields(source);
  const unfillable = unfillableFields(source, subject);
  const preview = renderLocal(v.body_template, SAMPLE_VALUES);
  const previewSubject = v.channel === "email" && v.subject_template ? renderLocal(v.subject_template, SAMPLE_VALUES).text : null;
  const [rtype, rid] = record.split(":");
  const real = useRenderedTemplate(template && rid ? template.id : null, rid ? { subject_type: rtype as SubjectType, subject_id: rid } : null);

  const insert = (field: string) => {
    const token = `{{ ${field} }}`;
    const el = body.current;
    const at = el?.selectionStart ?? v.body_template.length;
    const end = el?.selectionEnd ?? at;
    set({ body_template: v.body_template.slice(0, at) + token + v.body_template.slice(end) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(at + token.length, at + token.length);
    });
  };
  const toBody = (): MessageTemplateCreate => ({
    name: v.name.trim(),
    purpose: v.purpose,
    channel: v.channel,
    locale: v.locale.trim() || "en",
    subject_type: subject,
    subject_template: v.channel === "email" ? v.subject_template.trim() || null : null,
    body_template: v.body_template,
    description: v.description.trim() || null,
    whatsapp_template_name: v.channel === "whatsapp" ? v.whatsapp_template_name.trim() || null : null,
    whatsapp_language: v.channel === "whatsapp" ? v.whatsapp_language.trim() || null : null,
    whatsapp_parameters: v.channel === "whatsapp" ? v.whatsapp_parameters.split(/[,\s]+/).filter(Boolean) : [],
  });

  return (
    <form
      noValidate
      className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
      onSubmit={async (e) => {
        e.preventDefault();
        const b = toBody();
        const errs = validateMessageTemplate(b);
        setErrors(errs);
        if (Object.keys(errs).length) return;
        try {
          if (template) {
            const { purpose: _p, channel: _c, ...patch } = b;
            void _p;
            void _c;
            await update.mutateAsync({ template, patch });
          } else await create.mutateAsync(b);
          onDone();
        } catch (err) {
          setErrors({ _: errorText(err) });
        }
      }}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <TextInput label={t("messages.fields.name")} value={v.name} onChange={(name) => set({ name })} error={errors.name ? t("messages.errors.name") : undefined} placeholder={t("messages.placeholders.name")} />
        <div className="grid grid-cols-2 gap-3">
          <Select label={t("messages.fields.purpose")} value={v.purpose} onChange={(p) => set({ purpose: p as MessagePurpose })} disabled={!!template} options={PURPOSES.map((p) => ({ value: p, label: tx(`messages.purposes.${p}`) }))} />
          <Select label={t("messages.fields.channel")} value={v.channel} onChange={(c) => set({ channel: c as MessageChannel })} disabled={!!template} options={(["email", "whatsapp"] as const).map((c) => ({ value: c, label: tx(`messages.channels.${c}`) }))} />
        </div>
        {template && <p className="-mt-2 m-0 text-[12px] text-ink-4">{t("messages.fixedAfterCreate")}</p>}
        <TextInput label={t("messages.fields.locale")} value={v.locale} onChange={(locale) => set({ locale })} hint={t("messages.help.locale")} className="max-w-[200px]" />
        {v.channel === "email" && <TextInput label={t("messages.fields.subject")} value={v.subject_template} onChange={(subject_template) => set({ subject_template })} error={errors.subject_template} placeholder={t("messages.placeholders.subject")} />}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-end justify-between gap-2">
            <span className="text-[13px] font-medium text-ink">{t("messages.fields.body")}</span>
            <DropdownMenu
              label={t("messages.insertField")}
              trigger={
                <Button size="sm" variant="secondary" iconEnd={<IconChevronDown size={12} />}>
                  {t("messages.insertField")}
                </Button>
              }
              items={(fields.data ?? []).map((g) => ({ key: g.group, label: tx(`messages.groups.${g.group}`), items: g.fields.map((f) => ({ key: f, label: f, onSelect: () => insert(f) })) }))}
            />
          </div>
          <Textarea ref={body} label={t("messages.fields.body")} labelHidden value={v.body_template} onChange={(body_template) => set({ body_template })} rows={10} maxRows={18} className="[&_textarea]:font-mono [&_textarea]:text-[12.5px]" error={errors.body_template ? (unknown.length ? t("messages.errors.unknown", { list: unknown.join(", ") }) : t("messages.errors.body")) : undefined} spellCheck={false} />
        </div>
        {v.channel === "whatsapp" && (
          <div className="flex flex-col gap-3 rounded-card border border-hairline bg-subtle p-3">
            <Eyebrow>{t("messages.whatsapp.title")}</Eyebrow>
            <p className="m-0 text-[12.5px] text-ink-4">{t("messages.whatsapp.body")}</p>
            <div className="grid grid-cols-2 gap-3">
              <TextInput label={t("messages.whatsapp.name")} value={v.whatsapp_template_name} onChange={(whatsapp_template_name) => set({ whatsapp_template_name })} error={errors.whatsapp_template_name} mono />
              <TextInput label={t("messages.whatsapp.language")} value={v.whatsapp_language} onChange={(whatsapp_language) => set({ whatsapp_language })} error={errors.whatsapp_language} placeholder="en_US" mono />
            </div>
            <TextInput label={t("messages.whatsapp.parameters")} value={v.whatsapp_parameters} onChange={(whatsapp_parameters) => set({ whatsapp_parameters })} error={errors.whatsapp_parameters} hint={t("messages.whatsapp.parametersHint")} mono />
          </div>
        )}
        <TextInput label={t("messages.fields.description")} value={v.description} onChange={(description) => set({ description })} />
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <Eyebrow>{t("messages.preview")}</Eyebrow>
        {unknown.length > 0 && <Callout tone="block">{t("messages.errors.unknown", { list: unknown.join(", ") })}</Callout>}
        {unfillable.length > 0 && <Callout tone="warn">{t("messages.unfillable", { list: unfillable.join(", ") })}</Callout>}
        <div className="rounded-card border border-hairline bg-panel p-4 shadow-raise">
          {previewSubject && <div className="mb-2 border-b border-line-soft pb-2 text-[13.5px] font-semibold text-ink">{previewSubject}</div>}
          <MarkedText text={preview.text || t("messages.previewEmpty")} />
        </div>
        {preview.missing.length > 0 && <p className="m-0 text-[12px] text-ink-4">{t("messages.missing", { list: preview.missing.join(", ") })}</p>}
        {template && subject && (
          <div className="flex flex-col gap-2 rounded-card border border-hairline bg-subtle p-3">
            <RecordPicker label={t("messages.realRecord")} value={record} onChange={setRecord} types={[subject]} hint={t("messages.realRecordHint")} />
            {real.data && (
              <div className="rounded-control bg-panel p-3">
                {real.data.subject && <div className="mb-1 text-[13px] font-semibold text-ink">{real.data.subject}</div>}
                <MarkedText text={real.data.body} />
              </div>
            )}
            {real.error ? <p className="m-0 text-[12.5px] text-block-ink">{errorText(real.error)}</p> : null}
          </div>
        )}
        {errors._ && (
          <p role="alert" className="m-0 text-[12.5px] text-block-ink">
            {errors._}
          </p>
        )}
        <div className="mt-auto flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onDone}>
            {t("common.cancel")}
          </Button>
          <Button type="submit" variant="primary" loading={create.isPending || update.isPending}>
            {template ? t("common.save") : t("messages.create")}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Text with `[missing: field]` markers highlighted. */
function MarkedText({ text }: { text: string }) {
  const parts = text.split(/(\[missing: [a-z_.]+\])/g);
  return (
    <p className="m-0 whitespace-pre-wrap break-words text-[13px] leading-[20px] text-ink-2">
      {parts.map((p, i) =>
        /^\[missing: /.test(p) ? (
          <mark key={i} className="rounded-chip bg-warn-tint px-1 text-warn-ink">
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </p>
  );
}
