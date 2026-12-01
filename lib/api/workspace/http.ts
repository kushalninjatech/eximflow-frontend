import { isApiError } from "@/lib/api/core/errors";
import { api } from "@/lib/api/core/typed";
import type { WorkspaceApi } from "./api";

function form(file: Blob): FormData {
  const f = new FormData();
  f.append("file", file);
  return f;
}

export const workspaceHttp: WorkspaceApi = {
  get: () => api.get("/workspace"),
  update: (body) => api.patch("/workspace", { body }),
  brand: () => api.get("/workspace/brand"),
  putBrandImage: (kind, file) => (kind === "logo" ? api.put("/workspace/logo", { form: form(file) }) : api.put("/workspace/letterhead", { form: form(file) })),
  dataRequests: () => api.get("/workspace/data-requests"),
  dataRequest: (id) => api.get("/workspace/data-requests/{data_request_id}", { path: { data_request_id: id } }),
  requestExport: () => api.post("/workspace/exports"),
  deletionRequest: async () => {
    try {
      return await api.get("/workspace/deletion-request");
    } catch (e) {
      if (isApiError(e, "not_found")) return null;
      throw e;
    }
  },
  requestDeletion: (confirmName) => api.post("/workspace/deletion-request", { body: { confirm_name: confirmName } }),
  cancelDeletion: () => api.delete("/workspace/deletion-request"),
};
