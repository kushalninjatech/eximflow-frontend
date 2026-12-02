import { api, type Schema } from "@/lib/api/core/typed";
import type { FxRatesApi } from "./api";

export const fxRatesHttp: FxRatesApi = {
  list: (query) => api.get("/fx-rates", { query }),
  record: (body) => api.post("/fx-rates", { body: body as Schema<"FxRateCreate"> }),
  update: (id, body, ifMatch) => api.patch("/fx-rates/{fx_rate_id}", { path: { fx_rate_id: id }, body, ifMatch }),
  archive: (id, ifMatch) => api.delete("/fx-rates/{fx_rate_id}", { path: { fx_rate_id: id }, ifMatch }),
};
