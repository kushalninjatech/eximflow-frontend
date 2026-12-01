"use client";

import { useQuery } from "@tanstack/react-query";
import { etagOf } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { ALL } from "@/lib/api/setup/adapter";
import { mapListData, removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { TemplateQuery } from "./api";
import { documentTemplatesApi } from "./index";
import type { DocumentTemplate, DocumentTemplateCreate, DocumentTemplateUpdate, TemplatePreviewRequest } from "./logic";

export const templateKeys = {
  all: ["document-templates"] as const,
  list: (query: TemplateQuery = {}) => opKey("list_templates", { query: { limit: ALL, ...query } }),
  builtins: () => opKey("list_builtin_templates"),
  detail: (id: string) => opKey("get_template", { path: { document_template_id: id } }),
  preview: (body: TemplatePreviewRequest) => ["document-templates", "preview", body] as const,
};

export function useDocumentTemplates(query: TemplateQuery = {}) {
  return useQuery({ queryKey: templateKeys.list(query), queryFn: () => documentTemplatesApi().list({ limit: ALL, ...query }), select: (p) => p.items });
}

export function useBuiltinTemplates() {
  return useQuery({ queryKey: templateKeys.builtins(), queryFn: () => documentTemplatesApi().builtins(), staleTime: Infinity });
}

export function useDocumentTemplate(id: string | null | undefined) {
  return useQuery({ queryKey: templateKeys.detail(id ?? ""), queryFn: () => documentTemplatesApi().get(id!), enabled: !!id });
}

/** Live preview for TPL-02: pass a debounced body; previous HTML stays while the next renders. */
export function useTemplatePreview(body: TemplatePreviewRequest | null) {
  return useQuery({ queryKey: templateKeys.preview(body ?? { document_type_code: "PI", source: "" }), queryFn: () => documentTemplatesApi().preview(body!), enabled: !!body?.source, placeholderData: (prev) => prev, retry: false });
}

export function useCreateDocumentTemplate() {
  return useSetupMutation({ mutationFn: (body: DocumentTemplateCreate) => documentTemplatesApi().create(body), invalidate: () => [templateKeys.all] });
}

export function useUpdateDocumentTemplate() {
  return useSetupMutation({
    mutationFn: ({ template, patch }: { template: DocumentTemplate; patch: DocumentTemplateUpdate }) => documentTemplatesApi().update(template.id, patch, etagOf(template)),
    optimistic: [
      {
        key: templateKeys.all,
        update: (old, { template, patch }) =>
          mapListData<DocumentTemplate>(old, (items) =>
            items.map((t) => {
              if (t.id === template.id) return { ...t, ...Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined && v !== null)) } as DocumentTemplate;
              if (patch.is_default && t.document_type_code === template.document_type_code && t.locale === template.locale) return { ...t, is_default: false };
              return t;
            }),
          ),
      },
    ],
    invalidate: () => [templateKeys.all],
  });
}

export function useArchiveDocumentTemplate() {
  return useSetupMutation({
    mutationFn: (t: DocumentTemplate) => documentTemplatesApi().archive(t.id, etagOf(t)),
    optimistic: [{ key: templateKeys.all, update: (old, t) => removeFrom<DocumentTemplate>(old, t.id) }],
    invalidate: () => [templateKeys.all],
  });
}

export function useRestoreDocumentTemplate() {
  return useSetupMutation({ mutationFn: (t: DocumentTemplate) => documentTemplatesApi().restore(t.id), invalidate: () => [templateKeys.all] });
}
