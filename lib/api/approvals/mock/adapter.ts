import { runMock } from "@/lib/api/autonomy/shared";
import type { ApprovalsApi } from "../api";
import * as s from "./state";

export const mockApprovalsApi: ApprovalsApi = {
  list: (filters = {}, opts = {}) => runMock(() => s.listApprovals(filters, opts.cursor, opts.limit)),
  get: (id) => runMock(() => s.getApproval(id)),
  approve: (id, body, opts = {}) => runMock(() => s.approve(id, body, opts)),
  reject: (id, body, opts = {}) => runMock(() => s.reject(id, body, opts)),
  undo: (outboxItemId) => runMock(() => s.undo(outboxItemId)),
  reportWrong: (outboxItemId, reasonCode, note) => runMock(() => s.reportWrong(outboxItemId, reasonCode, note)),
  limits: () => runMock(() => s.getApprovalLimits()),
};
