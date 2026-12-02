import type { ApprovalLimits, ApprovalLimitsUpdate } from "./logic";

/** Approval limits (SET-08, QUO-07). Read: settings:manage or finance:read; write: settings:manage + finance:write. */
export interface ApprovalLimitsApi {
  get(): Promise<ApprovalLimits>;
  /** Whole-object PUT; `ifMatch` = `W/"<version>"` (`W/"0"` the first time). */
  set(body: ApprovalLimitsUpdate, ifMatch: string): Promise<ApprovalLimits>;
}
