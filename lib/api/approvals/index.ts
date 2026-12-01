import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, mockResponse, pickAdapter, request } from "@/lib/api/core";
import { meKeys } from "@/lib/api/me";
import { approveMock, getApprovalMock, listApprovalsMock, rejectMock } from "./mock-state";
import type { Approval, ApprovalQueue, ApproveInput } from "./types";

export type * from "./types";
export { autonomyEligibility, FILTERS, matchesFilter, nextAfter } from "./policy";

export interface ApprovalsApi {
  list(): Promise<ApprovalQueue>;
  get(id: string): Promise<Approval>;
  approve(id: string, input: ApproveInput): Promise<Approval>;
  reject(id: string, reason: string): Promise<Approval>;
}

const http: ApprovalsApi = {
  list: () => request("/approvals", { query: { status: "pending", limit: 50 } }),
  get: (id) => request(`/approvals/${encodeURIComponent(id)}`),
  approve: (id, input) => request(`/approvals/${encodeURIComponent(id)}/approve`, { method: "POST", body: input }),
  reject: (id, reason) => request(`/approvals/${encodeURIComponent(id)}/reject`, { method: "POST", body: { reason } }),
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
};

export const approvalsApi = pickAdapter({ mock, http });

export const approvalsKeys = {
  all: ["approvals"] as const,
  pending: () => [...approvalsKeys.all, "pending"] as const,
  detail: (id: string) => [...approvalsKeys.all, "detail", id] as const,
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
