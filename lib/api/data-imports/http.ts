import { apiUrl } from "@/lib/api/core/config";
import { api } from "@/lib/api/core/typed";
import type { ImportsApi } from "./api";

export const importsHttp: ImportsApi = {
  list: (query) => api.get("/imports", { query }),
  get: (id) => api.get("/imports/{import_id}", { path: { import_id: id } }),
  template: (kind) => api.get("/imports/templates/{kind}", { path: { kind }, query: { format: "json" } }),
  templateUrl: (kind, format) => apiUrl(`/imports/templates/${kind}`, { format }),
  upload: (file, kind) => {
    const form = new FormData();
    form.append("file", file, file.name ?? "import.csv");
    form.append("kind", kind);
    return api.post("/imports", { form });
  },
  confirmMapping: (id, columns) => api.post("/imports/{import_id}/confirm-mapping", { path: { import_id: id }, body: { columns } }),
  rows: (id, query) => api.get("/imports/{import_id}/rows", { path: { import_id: id }, query }),
  updateRow: (id, n, values, ifMatch) => api.patch("/imports/{import_id}/rows/{row_number}", { path: { import_id: id, row_number: n }, body: { values }, ifMatch }),
  confirm: (id) => api.post("/imports/{import_id}/confirm", { path: { import_id: id } }),
};
