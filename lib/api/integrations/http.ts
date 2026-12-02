import { api } from "@/lib/api/core/typed";
import type { IntegrationsApi } from "./api";

export const integrationsHttp: IntegrationsApi = {
  list: () => api.get("/integrations"),
  connect: (provider) => api.post("/integrations/{provider}/connect", { path: { provider } }),
  sync: (provider) => api.post("/integrations/{provider}/sync", { path: { provider } }),
  disconnect: async (provider) => {
    await api.delete("/integrations/{provider}", { path: { provider } });
  },
};
