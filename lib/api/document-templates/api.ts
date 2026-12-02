import type { QueryOf, Schema } from "@/lib/api/core/typed";
import type { BuiltinTemplate, DocumentTemplate, DocumentTemplateCreate, DocumentTemplateUpdate, TemplatePreviewRequest } from "./logic";

export type TemplateQuery = QueryOf<"/document-templates">;
export type TemplatePage = Schema<"DocumentTemplatePage">;

/** Document templates (TPL-01, TPL-02). Writes need `settings:manage`. */
export interface DocumentTemplatesApi {
  list(query?: TemplateQuery): Promise<TemplatePage>;
  builtins(): Promise<BuiltinTemplate[]>;
  get(id: string): Promise<DocumentTemplate>;
  create(body: DocumentTemplateCreate): Promise<DocumentTemplate>;
  update(id: string, body: DocumentTemplateUpdate, ifMatch: string): Promise<DocumentTemplate>;
  archive(id: string, ifMatch: string): Promise<void>;
  restore(id: string): Promise<DocumentTemplate>;
  /** Render a source against synthetic data (HTML), saving nothing. */
  preview(body: TemplatePreviewRequest): Promise<string>;
}
