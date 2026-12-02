import { api } from "@/lib/api/core/typed";
import type { AutomationsApi } from "./api";

export const httpAutomationsApi: AutomationsApi = {
  list: (opts = {}) => api.get("/automations", { signal: opts.signal }),
  setPaused: (key, paused) => api.put("/ai/features/{key}", { path: { key }, body: { enabled: !paused } }),
  setAllPaused: (paused) => api.put("/ai/features/{key}", { path: { key: "all" }, body: { enabled: !paused } }),
};
