import { api, type Schema } from "@/lib/api/core/typed";
import type { MessageTemplatesApi } from "./api";

export const messageTemplatesHttp: MessageTemplatesApi = {
  list: (query) => api.get("/message-templates", { query }),
  mergeFields: () => api.get("/message-templates/merge-fields"),
  get: (id) => api.get("/message-templates/{message_template_id}", { path: { message_template_id: id } }),
  create: (body) => api.post("/message-templates", { body: body as Schema<"MessageTemplateCreate"> }),
  update: (id, body, ifMatch) => api.patch("/message-templates/{message_template_id}", { path: { message_template_id: id }, body, ifMatch }),
  archive: async (id, ifMatch) => {
    await api.delete("/message-templates/{message_template_id}", { path: { message_template_id: id }, ifMatch });
  },
  render: (id, body) => api.post("/message-templates/{message_template_id}/render", { path: { message_template_id: id }, body }),
};
