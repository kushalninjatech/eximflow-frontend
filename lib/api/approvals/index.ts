import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { meKeys } from "@/lib/api/me";
import { approveMock, assignMock, getApprovalMock, getViewPreferenceMock, listApprovalsMock, rejectMock, saveViewPreferenceMock } from "./mock-state";
import type { Approval, ApprovalQueue, ApprovalsViewPreference, ApproveInput } from "./types";

export type * from "./types";
export {
  approvalKind,
  assignmentRefusal,
  autonomyEligibility,
  deadlineBucket,
  DEADLINE_BUCKETS,
  FILTERS,
  matchesFilter,
  matchesSearch,
  nextAfter,
  type AssignCandidate,
  type DeadlineBucket,
} from "./policy";
export { DEFAULT_VIEW_PREFERENCE } from "./mock-state";

export interface ApprovalsApi {
  list(): Promise<ApprovalQueue>;
  get(id: string): Promise<Approval>;
  approve(id: string, input: ApproveInput): Promise<Approval>;
  reject(id: string, reason: string): Promise<Approval>;
  /** Change who decides it (null = unassigned). Never approves, rejects or sends. */
  assign(id: string, userId: string | null): Promise<Approval>;
  viewPreference(): Promise<ApprovalsViewPreference>;
  saveViewPreference(p: ApprovalsViewPreference): Promise<ApprovalsViewPreference>;
}

const http: ApprovalsApi = {
  list: () => request("/approvals", { query: { status: "pending", limit: 50 } }),
  get: (id) => request(`/approvals/${encodeURIComponent(id)}`),
  approve: (id, input) => request(`/approvals/${encodeURIComponent(id)}/approve`, { method: "POST", body: input }),
  reject: (id, reason) => request(`/approvals/${encodeURIComponent(id)}/reject`, { method: "POST", body: { reason } }),
  // TODO(verify): not in backend brief §5
  assign: (id, userId) => request(`/approvals/${encodeURIComponent(id)}/assign`, { method: "POST", body: { user_id: userId } }),
  // TODO(verify): not in backend brief §5 (same shape as the other /me/view-preferences/<page> endpoints)
  viewPreference: () => request("/me/view-preferences/approvals"),
  saveViewPreference: (p) => request("/me/view-preferences/approvals", { method: "PUT", body: p }),
};

/** Wraps a synchronous mock mutation so errors surface as rejected promises after the usual latency. */
async function run<T>(fn: () => T): Promise<T> {
  await mockResponse(null);
  return structuredClone(fn());
}

const mock: ApprovalsApi = {
  list: () => run(() => listApprovalsMock("pending")),
  get: (id) => run(() => getApprovalMock(id)),
  approve: (id, input) => run(() => approveMock(id, input)),
  reject: (id, reason) => run(() => rejectMock(id, reason)),
  assign: (id, userId) => run(() => assignMock(id, userId)),
  viewPreference: () => mockResponse(getViewPreferenceMock(), 0),
  // Stored at once (localStorage), so a reload right after switching keeps the view.
  saveViewPreference: (p) => mockResponse(saveViewPreferenceMock(p), 0),
};

export const approvalsApi = pickAdapter({ mock, http });

export const approvalsKeys = {
  all: ["approvals"] as const,
  pending: () => [...approvalsKeys.all, "pending"] as const,
  detail: (id: string) => [...approvalsKeys.all, "detail", id] as const,
  preference: () => ["view-preference", "approvals"] as const,
};

const noRetryOn404 = (count: number, err: unknown) => !(err instanceof ApiError && err.status === 404) && count < 1;

export function useApprovals() {
  return useQuery({ queryKey: approvalsKeys.pending(), queryFn: approvalsApi.list });
}

/** One approval, for deep links to items that are no longer in the pending queue. */
export function useApproval(id: string | null, enabled = true) {
  return useQuery({
    queryKey: approvalsKeys.detail(id ?? ""),
    queryFn: () => approvalsApi.get(id!),
    enabled: !!id && enabled,
    retry: noRetryOn404,
  });
}

export function useApprove() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ApproveInput }) => approvalsApi.approve(id, input),
    onSuccess: (a) => {
      qc.setQueryData<ApprovalQueue>(approvalsKeys.pending(), (q) => (q ? { ...q, items: q.items.filter((x) => x.id !== a.id) } : q));
      qc.setQueryData(approvalsKeys.detail(a.id), a);
      void qc.invalidateQueries({ queryKey: approvalsKeys.all });
      void qc.invalidateQueries({ queryKey: meKeys.navCounts });
    },
  });
}

export function useReject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => approvalsApi.reject(id, reason),
    onSuccess: (a) => {
      qc.setQueryData<ApprovalQueue>(approvalsKeys.pending(), (q) => (q ? { ...q, items: q.items.filter((x) => x.id !== a.id) } : q));
      qc.setQueryData(approvalsKeys.detail(a.id), a);
      void qc.invalidateQueries({ queryKey: approvalsKeys.all });
      void qc.invalidateQueries({ queryKey: meKeys.navCounts });
    },
  });
}

/**
 * Board "Assigned to": reassign with an optimistic cache update, rolled back if the server refuses.
 * The board awaits `mutateAsync`, so a refusal also puts the card back and shows the reason.
 */
export function useAssignApproval() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, userId }: { id: string; userId: string | null }) => approvalsApi.assign(id, userId),
    onMutate: async ({ id, userId }) => {
      await qc.cancelQueries({ queryKey: approvalsKeys.pending() });
      const prev = qc.getQueryData<ApprovalQueue>(approvalsKeys.pending());
      qc.setQueryData<ApprovalQueue>(approvalsKeys.pending(), (q) => (q ? { ...q, items: q.items.map((a) => (a.id === id ? { ...a, assignee_id: userId } : a)) } : q));
      return { prev };
    },
    onError: (_err, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(approvalsKeys.pending(), ctx.prev);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: approvalsKeys.all }),
  });
}

export function useApprovalsViewPreference() {
  return useQuery({ queryKey: approvalsKeys.preference(), queryFn: approvalsApi.viewPreference, staleTime: Infinity });
}

export function useSaveApprovalsViewPreference() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: ApprovalsViewPreference) => approvalsApi.saveViewPreference(p),
    onMutate: (p) => qc.setQueryData(approvalsKeys.preference(), p),
  });
}
