import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { setApiMode } from "@/lib/api/core/config";
import { LC_IDS } from "../fixtures";
import { lcKeys, useLcScrutiny, useLetterOfCredit, useLettersOfCredit, useSaveLcScrutiny, useTransitionLetterOfCredit } from "../hooks";
import { resetTradeFinanceDb } from "../mock-db";
import { scrutinyPutBody } from "../logic";
import type { LetterOfCredit, Scrutiny } from "../types";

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

describe("LC hooks", () => {
  it("loads the register as cursor pages", async () => {
    const { result } = renderHook(() => useLettersOfCredit({ limit: 5 }), { wrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(5));
    expect(result.current.hasMore).toBe(true);
    await act(async () => {
      await result.current.loadMore();
    });
    await waitFor(() => expect(result.current.items).toHaveLength(9));
  });

  it("saves scrutiny optimistically and keeps the server's answer", async () => {
    const { result } = renderHook(() => ({ s: useLcScrutiny(LC_IDS.busan), save: useSaveLcScrutiny(LC_IDS.busan) }), { wrapper });
    await waitFor(() => expect(result.current.s.data).toBeDefined());
    const s = result.current.s.data!;
    const body = scrutinyPutBody(s.items, { "45A": { decision: "ok" } });
    act(() => result.current.save.mutate({ body, version: s.version }));
    await waitFor(() => expect(client.getQueryData<Scrutiny>(lcKeys.scrutiny(LC_IDS.busan))!.items.find((i) => i.clause_key === "45A")!.decision).toBe("ok"));
    await waitFor(() => expect(result.current.save.isSuccess).toBe(true));
    expect(client.getQueryData<Scrutiny>(lcKeys.scrutiny(LC_IDS.busan))!.version).toBe(s.version + 1);
  });

  it("rolls an optimistic status back when the server refuses the move", async () => {
    const { result } = renderHook(() => ({ lc: useLetterOfCredit(LC_IDS.alNoor), move: useTransitionLetterOfCredit(LC_IDS.alNoor) }), { wrapper });
    await waitFor(() => expect(result.current.lc.data).toBeDefined());
    const lc = result.current.lc.data!;
    act(() => result.current.move.mutate({ body: { to: "closed" }, version: lc.version }));
    await waitFor(() => expect(result.current.move.isError).toBe(true));
    expect(client.getQueryData<LetterOfCredit>(lcKeys.detail(LC_IDS.alNoor))!.status).toBe("accepted");
  });
});
