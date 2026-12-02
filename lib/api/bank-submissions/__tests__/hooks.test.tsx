import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { todayIso } from "@/lib/api/customs/mock-support";
import { resetTradeFinanceDb } from "@/lib/api/lc/mock-db";
import { SUBMISSION_IDS } from "../fixtures";
import { bankKeys, useBankSubmission, useBankSubmissions, useTransitionBankSubmission, useUpdateBankDiscrepancy } from "../hooks";
import type { BankSubmission } from "../types";

let client: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  resetTradeFinanceDb();
  setApiMode("mock");
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => setApiMode(null));

describe("bank submission hooks", () => {
  it("lists an LC's bills (LC-03f)", async () => {
    const { result } = renderHook(() => useBankSubmissions({ overdue: true }), { wrapper });
    await waitFor(() => expect(result.current.items.map((s) => s.ref)).toEqual(["BS-26-0004"]));
  });

  it("moves a bill optimistically and keeps the server's version", async () => {
    const { result } = renderHook(() => ({ s: useBankSubmission(SUBMISSION_IDS.alNoorDraft), move: useTransitionBankSubmission(SUBMISSION_IDS.alNoorDraft) }), { wrapper });
    await waitFor(() => expect(result.current.s.data).toBeDefined());
    const s = result.current.s.data!;
    act(() => result.current.move.mutate({ body: { to: "submitted", date: todayIso(), reference: "FBN/1" }, version: s.version }));
    await waitFor(() => expect(client.getQueryData<BankSubmission>(bankKeys.detail(s.id))!.status).toBe("submitted"));
    await waitFor(() => expect(result.current.move.isSuccess).toBe(true));
    expect(client.getQueryData<BankSubmission>(bankKeys.detail(s.id))!.version).toBe(s.version + 1);
  });

  it("resolves a discrepancy optimistically, rolling back on a stale version", async () => {
    const { result } = renderHook(() => ({ s: useBankSubmission(SUBMISSION_IDS.alNoor), upd: useUpdateBankDiscrepancy(SUBMISSION_IDS.alNoor) }), { wrapper });
    await waitFor(() => expect(result.current.s.data).toBeDefined());
    const d = result.current.s.data!.discrepancies![0];
    act(() => result.current.upd.mutate({ discrepancyId: d.id, body: { status: "waived" }, version: d.version + 5 }));
    await waitFor(() => expect(result.current.upd.isError).toBe(true));
    expect(client.getQueryData<BankSubmission>(bankKeys.detail(SUBMISSION_IDS.alNoor))!.open_discrepancies).toBe(1);
  });
});
