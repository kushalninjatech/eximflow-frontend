import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { MergeFieldGroup, MessageTemplate, MessageTemplateCreate, MessageTemplateUpdate, RenderRequest, RenderResult } from "./logic";

export type MessageTemplateQuery = QueryOf<"/message-templates">;
export type MessageTemplatePage = Schema<"MessageTemplatePage">;

/** Message templates (MSG-02). Writes need `settings:manage` and an If-Match; archived ones are read-only. */
export interface MessageTemplatesApi {
  list(query?: MessageTemplateQuery): Promise<MessageTemplatePage>;
  mergeFields(): Promise<MergeFieldGroup[]>;
  get(id: string): Promise<MessageTemplate>;
  create(body: MessageTemplateCreate): Promise<MessageTemplate>;
  update(id: string, body: MessageTemplateUpdate, ifMatch: string): Promise<MessageTemplate>;
  archive(id: string, ifMatch: string): Promise<void>;
  /** Fill a template from a record's master data (the composer and the preview). */
  render(id: string, body: RenderRequest): Promise<RenderResult>;
}
