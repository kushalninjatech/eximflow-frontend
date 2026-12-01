"use client";

import { useQuery } from "@tanstack/react-query";
import { etagOf } from "@/lib/api/core/etag";
import { opKey } from "@/lib/api/core/ops";
import { ALL } from "@/lib/api/setup/adapter";
import { removeFrom, useSetupMutation } from "@/lib/api/setup/query";
import type { MessageTemplateQuery } from "./api";
import { messageTemplatesApi } from "./index";
import type { MessageTemplate, MessageTemplateCreate, MessageTemplateUpdate, RenderRequest } from "./logic";

export const messageTemplateKeys = {
  all: ["message-templates"] as const,
  list: (query: MessageTemplateQuery = {}) => opKey("list_message_templates", { query: { limit: ALL, ...query } }),
  mergeFields: () => opKey("list_merge_fields"),
  detail: (id: string) => opKey("get_message_template", { path: { message_template_id: id } }),
  render: (id: string, body: RenderRequest) => ["message-templates", "render", id, body] as const,
};

/** Templates for a purpose/channel/record kind (the composer's template picker uses this too). */
export function useMessageTemplates(query: MessageTemplateQuery = {}) {
  return useQuery({ queryKey: messageTemplateKeys.list(query), queryFn: () => messageTemplatesApi().list({ limit: ALL, ...query }), select: (p) => p.items });
}

export function useMergeFields() {
  return useQuery({ queryKey: messageTemplateKeys.mergeFields(), queryFn: () => messageTemplatesApi().mergeFields(), staleTime: Infinity });
}

export function useMessageTemplate(id: string | null | undefined) {
  return useQuery({ queryKey: messageTemplateKeys.detail(id ?? ""), queryFn: () => messageTemplatesApi().get(id!), enabled: !!id });
}

/** The template filled for a record (composer, MSG-02 "Preview with a real record"). */
export function useRenderedTemplate(id: string | null | undefined, body: RenderRequest | null) {
  return useQuery({ queryKey: messageTemplateKeys.render(id ?? "", body ?? ({} as RenderRequest)), queryFn: () => messageTemplatesApi().render(id!, body!), enabled: !!id && !!body });
}

export function useCreateMessageTemplate() {
  return useSetupMutation({ mutationFn: (body: MessageTemplateCreate) => messageTemplatesApi().create(body), invalidate: () => [messageTemplateKeys.all] });
}

export function useUpdateMessageTemplate() {
  return useSetupMutation({ mutationFn: ({ template, patch }: { template: MessageTemplate; patch: MessageTemplateUpdate }) => messageTemplatesApi().update(template.id, patch, etagOf(template)), invalidate: () => [messageTemplateKeys.all] });
}

export function useArchiveMessageTemplate() {
  return useSetupMutation({
    mutationFn: (t: MessageTemplate) => messageTemplatesApi().archive(t.id, etagOf(t)),
    optimistic: [{ key: messageTemplateKeys.all, update: (old, t) => removeFrom<MessageTemplate>(old, t.id) }],
    invalidate: () => [messageTemplateKeys.all],
  });
}
