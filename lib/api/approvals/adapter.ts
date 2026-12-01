import { modeSwitch } from "@/lib/api/autonomy/shared";
import type { ApprovalsApi } from "./api";
import { httpApprovalsApi } from "./http";
import { mockApprovalsApi } from "./mock/adapter";
import { registerApprovalsMockOps } from "./mock/register";
import { registerApprovalsStream } from "./keys";

registerApprovalsMockOps();
registerApprovalsStream();

export const approvalsApi: ApprovalsApi = modeSwitch(mockApprovalsApi, httpApprovalsApi);
