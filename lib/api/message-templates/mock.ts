import { defineMockOp } from "@/lib/api/core/ops";
import { act, audit, checkIfMatch, checkIncludeArchived, invalidField, mockTable, mockUuid, nowIso, pageOf, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { MessageTemplatesApi } from "./api";
import { messageTemplateFixtures } from "./fixtures";
import { ALWAYS_GROUPS, catalogueGroups, PURPOSE_LABELS, renderLocal, SAMPLE_VALUES, SUBJECT_GROUPS, validateMessageTemplate, type MessageTemplate, type MessageTemplateCreate } from "./logic";

export const messageTemplatesTable = mockTable(messageTemplateFixtures, "Message template");

function check(v: Partial<MessageTemplateCreate>) {
  const e = validateMessageTemplate(v);
  const [f] = Object.keys(e);
  if (f) {
    const code = f === "subject_template" ? "email_only_subject" : f === "whatsapp_language" ? "whatsapp_needs_language" : e[f].includes("don't exist") ? "unknown_fields" : "invalid";
    throw invalidField(f, e[f], code);
  }
}

function checkName(name: string, exclude?: string) {
  if (messageTemplatesTable.all().some((t) => !t.archived_at && t.id !== exclude && t.name.trim().toLowerCase() === name.trim().toLowerCase())) throw problem(409, "Another message template already has this name.", { code: "name_taken" });
}

export const messageTemplatesMock: MessageTemplatesApi = {
  async list(query = {}) {
    checkIncludeArchived(query.include_archived);
    const rows = messageTemplatesTable
      .all()
      .filter((t) => query.include_archived || !t.archived_at)
      .filter((t) => !query.purpose || t.purpose === query.purpose)
      .filter((t) => !query.channel || t.channel === query.channel)
      .filter((t) => !query.subject_type || !t.subject_type || t.subject_type === query.subject_type)
      .sort((a, b) => a.purpose.localeCompare(b.purpose) || a.name.localeCompare(b.name));
    return respond(pageOf(rows, query.cursor, query.limit));
  },
  mergeFields: () => respond(catalogueGroups()),
  get: async (id) => respond(messageTemplatesTable.find(id)),
  create: (body) =>
    act(() => {
      requirePermission("settings:manage");
      check(body);
      checkName(body.name);
      const now = nowIso();
      const purpose = body.purpose ?? "general";
      const row: MessageTemplate = {
        id: mockUuid(),
        name: body.name.trim(),
        purpose,
        purpose_label: PURPOSE_LABELS[purpose],
        channel: body.channel ?? "email",
        locale: body.locale ?? "en",
        description: body.description ?? null,
        subject_template: body.subject_template ?? null,
        body_template: body.body_template,
        subject_type: body.subject_type ?? null,
        whatsapp_template_name: body.whatsapp_template_name ?? null,
        whatsapp_language: body.whatsapp_language ?? null,
        whatsapp_parameters: body.whatsapp_parameters ?? [],
        archived_at: null,
        created_at: now,
        updated_at: now,
        version: 1,
      };
      messageTemplatesTable.insert(row);
      audit({ subject_type: "message_template", subject_id: row.id, action: "create", summary: `Added message template ${row.name}` });
      return row;
    }),
  update: (id, body, ifMatch) =>
    act(() => {
      requirePermission("settings:manage");
      const t = messageTemplatesTable.find(id);
      checkIfMatch(t.version, ifMatch);
      if (t.archived_at) throw problem(409, "This record is archived. Restore it first.", { code: "subject_archived" });
      const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) as Partial<MessageTemplate>;
      const next: MessageTemplate = { ...t, ...clean, version: t.version + 1, updated_at: nowIso() };
      check({ ...next, whatsapp_parameters: next.whatsapp_parameters });
      if (body.name) checkName(body.name, id);
      messageTemplatesTable.put(next);
      audit({ subject_type: "message_template", subject_id: id, action: "update", summary: `Changed message template ${next.name}` });
      return next;
    }),
  archive: (id, ifMatch) =>
    act(() => {
      requirePermission("settings:manage");
      const t = messageTemplatesTable.find(id);
      checkIfMatch(t.version, ifMatch);
      messageTemplatesTable.put({ ...t, archived_at: nowIso(), version: t.version + 1 });
      audit({ subject_type: "message_template", subject_id: id, action: "delete", summary: `Archived message template ${t.name}` });
    }),
  async render(id, body) {
    const t = messageTemplatesTable.find(id);
    if (t.subject_type && t.subject_type !== body.subject_type) throw invalidField("subject_type", `This template is for ${t.subject_type.replace(/_/g, " ")}s.`, "wrong_subject");
    const groups = new Set<string>([...ALWAYS_GROUPS, ...(SUBJECT_GROUPS[body.subject_type] ?? [])]);
    const values = Object.fromEntries(Object.entries(SAMPLE_VALUES).filter(([k]) => k === "today" || groups.has(k.split(".")[0])));
    const b = renderLocal(t.body_template, values);
    const s = t.subject_template ? renderLocal(t.subject_template, values) : null;
    return respond({
      template_id: t.id,
      channel: t.channel,
      body: b.text,
      subject: s?.text ?? null,
      missing: [...new Set([...b.missing, ...(s?.missing ?? [])])].sort(),
      whatsapp_template: t.whatsapp_template_name && t.whatsapp_language ? { name: t.whatsapp_template_name, language: t.whatsapp_language, parameters: t.whatsapp_parameters.map((p) => values[p] ?? `[missing: ${p}]`) } : null,
    });
  },
};

export function registerMessageTemplatesMockOps(): void {
  defineMockOp("list_message_templates", ({ query }) => messageTemplatesMock.list(query));
  defineMockOp("list_merge_fields", () => messageTemplatesMock.mergeFields());
  defineMockOp("get_message_template", ({ path }) => messageTemplatesMock.get(path!.message_template_id));
  defineMockOp("create_message_template", ({ body }) => messageTemplatesMock.create(body!));
  defineMockOp("update_message_template", ({ path, body, ifMatch }) => messageTemplatesMock.update(path!.message_template_id, body!, ifMatch ?? ""));
  defineMockOp("archive_message_template", async ({ path, ifMatch }) => {
    await messageTemplatesMock.archive(path!.message_template_id, ifMatch ?? "");
    return undefined as never;
  });
  defineMockOp("render_message_template", ({ path, body }) => messageTemplatesMock.render(path!.message_template_id, body!));
}
registerMessageTemplatesMockOps();
