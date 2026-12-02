import { api } from "@/lib/api/core/typed";
import type { CountryPacksApi } from "./api";

export const countryPacksHttp: CountryPacksApi = {
  list: () => api.get("/country-packs"),
  get: (code) => api.get("/country-packs/{code}", { path: { code } }),
  setEnabled: (codes) => api.put("/workspace/country-packs", { body: { codes } }),
};
