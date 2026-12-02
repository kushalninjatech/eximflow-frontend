import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/core";
import { approvalsApi, approvalsKeys, useAssignApproval, type Approval, type ApprovalQueue } from "@/lib/api/approvals/legacy";
import { listApprovalsMock, resetApprovalsMock } from "@/lib/api/approvals/legacy/mock-state";

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  qc.setQueryData(approvalsKeys.pending(), listApprovalsMock());
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useAssignApproval(), { wrapper });
  const assigneeOf = (id: string) => qc.getQueryData<ApprovalQueue>(approvalsKeys.pending())!.items.find((a) => a.id === id)!.assignee_id;
  return { qc, result, assigneeOf };
}

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

beforeEach(() => resetApprovalsMock());
afterEach(() => vi.restoreAllMocks());

describe("useAssignApproval", () => {
  it("moves the approval to the new assignee at once, before the server answers", async () => {
    const d = deferred<Approval>();
    vi.spyOn(approvalsApi, "assign").mockReturnValue(d.promise);
    const { result, assigneeOf } = setup();
    expect(assigneeOf("apr-coa-0415")).toBe("usr_arjun");
    act(() => result.current.mutate({ id: "apr-coa-0415", userId: "usr_priya" }));
    await waitFor(() => expect(assigneeOf("apr-coa-0415")).toBe("usr_priya"));
    d.resolve({ ...listApprovalsMock().items.find((a) => a.id === "apr-coa-0415")!, assignee_id: "usr_priya" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("rolls back when the server refuses, and surfaces the reason", async () => {
    const d = deferred<Approval>();
    vi.spyOn(approvalsApi, "assign").mockReturnValue(d.promise);
    const { result, assigneeOf } = setup();
    let failure: unknown;
    act(() => {
      result.current.mutateAsync({ id: "apr-pay-0384", userId: "usr_arjun" }).catch((e) => (failure = e));
    });
    await waitFor(() => expect(assigneeOf("apr-pay-0384")).toBe("usr_arjun"));
    d.reject(new ApiError({ title: "Not allowed", status: 422, detail: "Arjun Rao (Logistics lead) can’t approve payments." }));
    await waitFor(() => expect(assigneeOf("apr-pay-0384")).toBe("usr_vikram"));
    expect(failure).toBeInstanceOf(ApiError);
  });

  it("against the mock: an allowed move sticks after the refetch, a refused one comes back", async () => {
    const { result, assigneeOf } = setup();
    await act(() => result.current.mutateAsync({ id: "apr-frt-0421", userId: "usr_arjun" }));
    await waitFor(() => expect(assigneeOf("apr-frt-0421")).toBe("usr_arjun"));
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "apr-dg-0418", userId: "usr_rohan" })).rejects.toThrow(/view-only/);
    });
    expect(assigneeOf("apr-dg-0418")).toBe("usr_arjun");
  });
});
