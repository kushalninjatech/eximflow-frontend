import { api } from "@/lib/api/core/typed";
import type { ApprovalLimitsApi } from "./api";

export const approvalLimitsHttp: ApprovalLimitsApi = {
  get: () => api.get("/settings/approval-limits"),
  set: (body, ifMatch) => api.put("/settings/approval-limits", { body, ifMatch }),
};
