/**
 * Registers the approvals mock behind the typed operations (`callOp`, `useOp`) for code outside this module
 * (home, record rails, the shell's counts). `undo` and `get_approval_limits` belong to other modules' screens
 * too (composer, settings); they are registered only if nobody has yet.
 */
import { defineMockOp, hasMockOp } from "@/lib/api/core/ops";
import { mockApprovalsApi as m } from "./adapter";

let registered = false;

export function registerApprovalsMockOps(): void {
  if (registered) return;
  registered = true;
  defineMockOp("list_approvals", ({ query = {} }) => m.list({ status: query?.status, automation: query?.automation ?? null, tab: query?.tab }, { cursor: query?.cursor, limit: query?.limit ?? undefined }));
  defineMockOp("get_approval", ({ path }) => m.get(path!.approval_id));
  defineMockOp("approve", ({ path, body, ifMatch }) => m.approve(path!.approval_id, body ?? { allow_similar: false }, { ifMatch }));
  defineMockOp("reject", ({ path, body, ifMatch }) => m.reject(path!.approval_id, body!, { ifMatch }));
  if (!hasMockOp("undo")) defineMockOp("undo", ({ path }) => m.undo(path!.outbox_item_id));
  if (!hasMockOp("get_approval_limits")) defineMockOp("get_approval_limits", () => m.limits());
}
