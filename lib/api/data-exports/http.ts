import { api, type Schema } from "@/lib/api/core/typed";
import type { ExportsApi } from "./api";

export const exportsHttp: ExportsApi = {
  list: (query) => api.get("/exports", { query }),
  get: (id) => api.get("/exports/{export_id}", { path: { export_id: id } }),
  resources: () => api.get("/exports/resources"),
  create: (body) => api.post("/exports", { body: body as Schema<"ExportCreate"> }),
};
