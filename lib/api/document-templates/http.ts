import { api, type Schema } from "@/lib/api/core/typed";
import { requestText } from "@/lib/api/setup/text";
import type { DocumentTemplatesApi } from "./api";

export const documentTemplatesHttp: DocumentTemplatesApi = {
  list: (query) => api.get("/document-templates", { query }),
  builtins: () => api.get("/document-templates/builtin"),
  get: (id) => api.get("/document-templates/{document_template_id}", { path: { document_template_id: id } }),
  create: (body) => api.post("/document-templates", { body: body as Schema<"DocumentTemplateCreate"> }),
  update: (id, body, ifMatch) => api.patch("/document-templates/{document_template_id}", { path: { document_template_id: id }, body, ifMatch }),
  archive: async (id, ifMatch) => {
    await api.delete("/document-templates/{document_template_id}", { path: { document_template_id: id }, ifMatch });
  },
  restore: (id) => api.post("/document-templates/{document_template_id}/restore", { path: { document_template_id: id } }),
  // The preview answers text/html, so it bypasses the JSON client.
  preview: (body) => requestText("/document-templates/preview", { method: "POST", body: { letterhead_lines: [], ...body } }),
};
