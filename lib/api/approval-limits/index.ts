/** Approval limits (SET-08): interface, http + mock adapters; hooks in `./hooks`, guards in `./logic`. */
import { byMode } from "@/lib/api/setup/adapter";
import { approvalLimitsHttp } from "./http";
import { approvalLimitsMock } from "./mock";

export type * from "./api";
export * from "./logic";
export { approvalLimitsHttp, approvalLimitsMock };
export const approvalLimitsApi = byMode({ mock: approvalLimitsMock, http: approvalLimitsHttp });
