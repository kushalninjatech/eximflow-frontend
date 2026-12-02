import { api } from "@/lib/api/core/typed";
import type { NumberingApi } from "./api";

export const numberingHttp: NumberingApi = {
  list: () => api.get("/numbering-series"),
  put: (key, body, ifMatch) => api.put("/numbering-series/{key}", { path: { key }, body, ifMatch }),
  preview: (key) => api.get("/numbering-series/{key}/preview", { path: { key } }),
};
