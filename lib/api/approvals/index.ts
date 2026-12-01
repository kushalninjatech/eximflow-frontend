/**
 * Approvals 2.0 — "Waiting for you" (AI-02..AI-05, plan §6.4): the queue grouped by desk and urgency, risk flags,
 * the routing policy, J/K/A/E/R, batch approve, undo countdown and phone swipe.
 *
 *   import { useApprovalQueue, useApprove, useReject, useUndoApproval } from "@/lib/api/approvals";
 *   import { groupQueue, toCardModel, partitionBatch, swipeAction, undoState } from "@/lib/api/approvals/logic";
 *
 * The pre-contract layer the current Approvals screens use lives in `./legacy` until stage 2 replaces them.
 */
export type * from "./types";
export type { ApprovalsApi } from "./api";
export { approvalsApi } from "./adapter";
export { httpApprovalsApi } from "./http";
export { mockApprovalsApi } from "./mock/adapter";
export { resetApprovalsMockV2, onApprovalChanged, setMockApprovalLimits } from "./mock/state";
export { APPROVAL_IDS } from "./mock/fixtures";
export { approvalsKeys, registerApprovalsStream } from "./keys";
export * from "./hooks";
