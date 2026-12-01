import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/core";
import { ordersApi, ordersKeys, resetOrdersMock, useMoveOrderStage, type OrdersBoard, type OrdersQuery } from "../index";

const query: OrdersQuery = { view: "all", group_by: "stage", show_empty: true };
const counts = (b: OrdersBoard | undefined) => Object.fromEntries((b?.groups ?? []).map((g) => [g.key, g.count]));

async function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  qc.setQueryData(ordersKeys.list(query), await ordersApi.list(query));
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const hook = renderHook(() => useMoveOrderStage(), { wrapper });
  return { qc, hook, board: () => qc.getQueryData<OrdersBoard>(ordersKeys.list(query)) };
}

describe("useMoveOrderStage", () => {
  beforeEach(() => resetOrdersMock());
  afterEach(() => vi.restoreAllMocks());

  it("moves the card in the cached board before the server answers", async () => {
    let release!: () => void;
    const real = ordersApi.moveStage;
    vi.spyOn(ordersApi, "moveStage").mockImplementation((id, stage) => new Promise((r) => (release = () => r(real(id, stage)))));
    const { qc, hook, board } = await setup();
    expect(counts(board())).toMatchObject({ requirement: 3, quotation_sent: 3 });

    let done!: Promise<unknown>;
    act(() => {
      done = hook.result.current.mutateAsync({ id: "ord-rfq-0231", stage: "quotation_sent" });
    });
    await waitFor(() => expect(counts(board())).toMatchObject({ requirement: 2, quotation_sent: 4 }));

    release();
    const res = (await done) as Awaited<ReturnType<typeof ordersApi.moveStage>>;
    expect(res.draft?.text).toBe("Quotation QT-26-118 drafted · waiting in Approvals");
    expect(board()?.groups[1].items.map((r) => r.id)).toContain("ord-rfq-0231");
    // Settling marks the lists stale so the next read refetches the server's version (new ref, draft status).
    await waitFor(() => expect(qc.getQueryState(ordersKeys.list(query))?.isInvalidated).toBe(true));
  });

  it("puts the card back when the server refuses", async () => {
    let refuse!: () => void;
    vi.spyOn(ordersApi, "moveStage").mockImplementation(
      () => new Promise((_, reject) => (refuse = () => reject(new ApiError({ title: "Conflict", status: 409, detail: "Orders only move forward." })))),
    );
    const { hook, board } = await setup();
    const before = board();

    let done!: Promise<unknown>;
    act(() => {
      done = hook.result.current.mutateAsync({ id: "ord-rfq-0204", stage: "requirement" });
    });
    await waitFor(() => expect(counts(board())).toMatchObject({ requirement: 4, po_received: 1 }));

    refuse();
    await expect(done).rejects.toThrow("Orders only move forward.");
    await waitFor(() => expect(counts(board())).toEqual(counts(before)));
  });
});
