import { api } from "@/lib/api/core/typed";
import type { AuditApi } from "./api";

export const auditHttp: AuditApi = {
  list: (query) => api.get("/audit", { query }),
};
