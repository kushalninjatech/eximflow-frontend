import { defineMockOp } from "@/lib/api/core/ops";
import { act, audit, checkIfMatch, invalidField, mockTable, mockUuid, nowIso, pageOf, problem, requirePermission, respond } from "@/lib/api/setup/mock-kit";
import type { DocumentTemplatesApi } from "./api";
import { builtinFixtures, templateFixtures } from "./fixtures";
import { LOCALE_RE, sourceProblem, VARIANT_RE, type DocumentTemplate, type TemplatePreviewRequest } from "./logic";

export const templatesTable = mockTable(templateFixtures, "Template");

const SAMPLE: Record<string, string> = {
  "document.number": "PI/26-27/088",
  "document.date": "2 Dec 2026",
  "buyer.name": "Hanseatic Chemie GmbH",
  "buyer.country": "Germany",
  "totals.amount": "48,600.00",
  "totals.currency": "USD",
  "l.description": "Sodium benzoate, food grade (HS 2916.31)",
  "l.quantity": "18.000 MT",
  "l.amount": "48,600.00",
};

/** A tiny stand-in for the server's sandboxed render: placeholders get synthetic values, loops run once. */
function render(body: TemplatePreviewRequest): string {
  const problemText = sourceProblem(body.source);
  if (problemText) throw invalidField("source", `The template can't be used: ${problemText}`, "template_invalid");
  return body.source
    .replace(/\{%-?\s*for line in letterhead\s*-?%\}([\s\S]*?)\{%-?\s*endfor\s*-?%\}/g, (_, inner: string) => (body.letterhead_lines ?? []).map((l) => inner.replace(/\{\{\s*line\s*\}\}/g, l)).join(""))
    .replace(/\{%[^%]*%\}/g, "")
    .replace(/\{\{\s*([a-z_.]+)\s*\}\}/g, (_, key: string) => SAMPLE[key] ?? `[missing: ${key}]`);
}

function clearDefault(row: Pick<DocumentTemplate, "document_type_code" | "locale" | "id">) {
  templatesTable.update((t) => t.document_type_code === row.document_type_code && t.locale === row.locale && t.id !== row.id && t.is_default, (t) => ({ ...t, is_default: false }));
}

function keyTaken(t: Pick<DocumentTemplate, "document_type_code" | "variant" | "locale">, exclude?: string) {
  return templatesTable.all().some((x) => !x.archived_at && x.id !== exclude && x.document_type_code === t.document_type_code && x.variant === t.variant && x.locale === t.locale);
}

export const documentTemplatesMock: DocumentTemplatesApi = {
  async list(query = {}) {
    const rows = templatesTable
      .all()
      .filter((t) => !t.archived_at)
      .filter((t) => !query.type || t.document_type_code === query.type)
      .sort((a, b) => a.document_type_code.localeCompare(b.document_type_code) || Number(b.is_default) - Number(a.is_default) || a.name.localeCompare(b.name));
    return respond(pageOf(rows, query.cursor, query.limit));
  },
  builtins: () => respond(builtinFixtures()),
  get: async (id) => respond(templatesTable.find(id)),
  create: (body) =>
    act(() => {
      requirePermission("settings:manage");
      const variant = body.variant ?? "standard";
      const locale = body.locale ?? "en";
      if (!VARIANT_RE.test(variant)) throw invalidField("variant", "Use lowercase letters, digits, - or _ (up to 40).");
      if (!LOCALE_RE.test(locale)) throw invalidField("locale", "Use a language code like en or es-MX.");
      render({ document_type_code: body.document_type_code, source: body.source });
      if (keyTaken({ document_type_code: body.document_type_code, variant, locale })) throw problem(409, "A template for this document type, variant and language already exists.", { code: "template_exists" });
      const now = nowIso();
      const row: DocumentTemplate = { id: mockUuid(), document_type_code: body.document_type_code, name: body.name.trim(), description: body.description ?? null, source: body.source, variant, locale, letterhead_lines: body.letterhead_lines ?? [], logo_document_id: body.logo_document_id ?? null, is_active: body.is_active ?? true, is_default: body.is_default ?? false, archived_at: null, created_at: now, updated_at: now, version: 1 };
      if (row.is_default) clearDefault(row);
      templatesTable.insert(row);
      audit({ subject_type: "document_template", subject_id: row.id, action: "create", summary: `Added template ${row.name}` });
      return row;
    }),
  update: (id, body, ifMatch) =>
    act(() => {
      requirePermission("settings:manage");
      const t = templatesTable.find(id);
      checkIfMatch(t.version, ifMatch);
      if (t.archived_at) throw problem(409, "This record is archived. Restore it first.", { code: "subject_archived" });
      if (body.source) render({ document_type_code: t.document_type_code, source: body.source });
      const clean = Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined && v !== null)) as Partial<DocumentTemplate>;
      const next: DocumentTemplate = { ...t, ...clean, version: t.version + 1, updated_at: nowIso() };
      if (body.is_default) clearDefault(next);
      if (body.is_active === false && t.is_default) next.is_default = false;
      templatesTable.put(next);
      audit({ subject_type: "document_template", subject_id: id, action: "update", summary: `Changed template ${next.name}` });
      return next;
    }),
  archive: (id, ifMatch) =>
    act(() => {
      requirePermission("settings:manage");
      const t = templatesTable.find(id);
      checkIfMatch(t.version, ifMatch);
      templatesTable.put({ ...t, archived_at: nowIso(), is_default: false, version: t.version + 1 });
      audit({ subject_type: "document_template", subject_id: id, action: "delete", summary: `Archived template ${t.name}` });
    }),
  restore: (id) =>
    act(() => {
      requirePermission("settings:manage");
      const t = templatesTable.find(id);
      if (keyTaken(t, id)) throw problem(409, "Another template now uses this document type, variant and language. Archive it first.", { code: "template_taken" });
      const next = { ...t, archived_at: null, version: t.version + 1 };
      templatesTable.put(next);
      audit({ subject_type: "document_template", subject_id: id, action: "restore", summary: `Restored template ${t.name}` });
      return next;
    }),
  preview: async (body) => respond(render(body)),
};

export function registerDocumentTemplatesMockOps(): void {
  defineMockOp("list_templates", ({ query }) => documentTemplatesMock.list(query));
  defineMockOp("list_builtin_templates", () => documentTemplatesMock.builtins());
  defineMockOp("get_template", ({ path }) => documentTemplatesMock.get(path!.document_template_id));
  defineMockOp("create_template", ({ body }) => documentTemplatesMock.create(body!));
  defineMockOp("update_template", ({ path, body, ifMatch }) => documentTemplatesMock.update(path!.document_template_id, body!, ifMatch ?? ""));
  defineMockOp("delete_template", async ({ path, ifMatch }) => {
    await documentTemplatesMock.archive(path!.document_template_id, ifMatch ?? "");
    return undefined as never;
  });
  defineMockOp("restore_template", ({ path }) => documentTemplatesMock.restore(path!.document_template_id));
  // The generated type says `undefined` (the response is text/html); the mock returns the HTML string.
  defineMockOp("preview_template", ({ body }) => documentTemplatesMock.preview(body!) as unknown as Promise<undefined>);
}
registerDocumentTemplatesMockOps();
