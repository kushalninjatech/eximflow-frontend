import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/core";
import { resetShipmentsMock, shipmentsApi, shipmentsKeys, useMoveShipment, type ShipmentDetail, type ShipmentList, type ShipmentSummary } from "..";

function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

async function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  qc.setQueryData(shipmentsKeys.list({}, "stage"), await shipmentsApi.list({}, "stage"));
  qc.setQueryData(shipmentsKeys.detail("EXP-0425"), await shipmentsApi.get("EXP-0425"));
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  const { result } = renderHook(() => useMoveShipment(), { wrapper });
  const stageGroupOf = (id: string) => qc.getQueryData<ShipmentList>(shipmentsKeys.list({}, "stage"))!.groups.find((g) => g.items.some((r) => r.id === id))?.key;
  const fileStage = (id: string) => qc.getQueryData<ShipmentDetail>(shipmentsKeys.detail(id))?.stage;
  return { qc, result, stageGroupOf, fileStage };
}

beforeEach(() => resetShipmentsMock());
afterEach(() => vi.restoreAllMocks());

describe("useMoveShipment", () => {
  it("moves the card and the open file at once, before the server answers", async () => {
    const d = deferred<ShipmentSummary>();
    vi.spyOn(shipmentsApi, "transition").mockReturnValue(d.promise);
    const { result, stageGroupOf, fileStage } = await setup();
    expect(stageGroupOf("EXP-0425")).toBe("planning");
    act(() => result.current.mutate({ id: "EXP-0425", to: "booking", reason: "test" }));
    await waitFor(() => expect(stageGroupOf("EXP-0425")).toBe("booking"));
    expect(fileStage("EXP-0425")).toBe("booking");
    expect(shipmentsApi.transition).toHaveBeenCalledWith("EXP-0425", { to: "booking", reason: "test" });
    d.resolve({ ...(await shipmentsApi.get("EXP-0425")), stage: "booking" });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
  });

  it("puts everything back when the server refuses, and passes the reason on", async () => {
    const d = deferred<ShipmentSummary>();
    vi.spyOn(shipmentsApi, "transition").mockReturnValue(d.promise);
    const { result, stageGroupOf, fileStage } = await setup();
    let failure: unknown;
    act(() => {
      result.current.mutateAsync({ id: "EXP-0425", to: "booking", reason: "test" }).catch((e) => (failure = e));
    });
    await waitFor(() => expect(stageGroupOf("EXP-0425")).toBe("booking"));
    d.reject(new ApiError({ title: "Transition blocked", status: 422, detail: "Booking isn’t confirmed yet" }));
    await waitFor(() => expect(stageGroupOf("EXP-0425")).toBe("planning"));
    expect(fileStage("EXP-0425")).toBe("planning");
    expect(failure).toBeInstanceOf(ApiError);
  });

  it("against the mock: an allowed move sticks after the refetch, a refused one comes back", async () => {
    const { result, stageGroupOf } = await setup();
    await act(() => result.current.mutateAsync({ id: "EXP-0425", to: "booking", reason: "test" }));
    await waitFor(() => expect(stageGroupOf("EXP-0425")).toBe("booking"));
    await act(async () => {
      await expect(result.current.mutateAsync({ id: "EXP-0425", to: "customs", reason: "test" })).rejects.toMatchObject({ status: 409 });
    });
    await waitFor(() => expect(stageGroupOf("EXP-0425")).toBe("booking"));
  });
});
