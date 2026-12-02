import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { setApiMode } from "@/lib/api/core/config";
import { sid } from "../fixtures/directory";
import { resetSalesMock } from "../mock/db";
import { useEnquiries, useEnquiry, useEnquiryAnalysis, useTransitionEnquiry } from "@/lib/api/enquiries/hooks";
import { useQuotationBoard, useSendQuotation, useUpdateQuotation, useQuotation } from "@/lib/api/quotations/hooks";
import { usePipeline } from "../hooks";

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  const Wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, Wrapper };
}

beforeEach(() => {
  setApiMode("mock");
  resetSalesMock();
});
afterEach(() => setApiMode(null));

describe("sales hooks (mock mode)", () => {
  it("pages enquiries and reads the analysis (null before the first run)", async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => ({ list: useEnquiries({ limit: 5 }), a: useEnquiryAnalysis(sid("r", 11)) }), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.list.items).toHaveLength(5));
    expect(result.current.list.hasMore).toBe(true);
    await act(async () => {
      await result.current.list.loadMore();
    });
    await waitFor(() => expect(result.current.list.items).toHaveLength(10));
    await waitFor(() => expect(result.current.a.isSuccess).toBe(true));
    expect(result.current.a.data).toBeNull();
  });

  it("moves a quotation card at once and rolls back when the server refuses", async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => ({ board: useQuotationBoard({ group_by: "stage" }), send: useSendQuotation() }), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.board.data).toBeTruthy());
    const draftCount = result.current.board.data!.groups.find((g) => g.key === "draft")!.count;
    // QT-26-0124 has incomplete pricing: the server refuses to send it.
    await act(async () => {
      await result.current.send.mutateAsync({ id: sid("q", 11), version: 2, message: null }).catch(() => undefined);
    });
    await waitFor(() => expect(result.current.send.error?.message).toMatch(/Finish the pricing/));
    await waitFor(() => expect(result.current.board.data!.groups.find((g) => g.key === "draft")!.count).toBe(draftCount));
  });

  it("transitions an enquiry optimistically and settles from the server", async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => ({ r: useEnquiry(sid("r", 4)), t: useTransitionEnquiry() }), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.r.data?.status).toBe("new"));
    await act(async () => {
      await result.current.t.mutateAsync({ id: sid("r", 4), body: { to: "lost", reason: "Price too high" } });
    });
    await waitFor(() => expect(result.current.r.data?.status).toBe("lost"));
  });

  it("saves the quotation editor with If-Match and surfaces a 412", async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => ({ q: useQuotation(sid("q", 5)), save: useUpdateQuotation(sid("q", 5)) }), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.q.data).toBeTruthy());
    const v = result.current.q.data!.version;
    await act(async () => {
      await result.current.save.mutateAsync({ body: { notes: "Hold price 30 days" }, version: v });
    });
    await waitFor(() => expect(result.current.q.data?.notes).toBe("Hold price 30 days"));
    await act(async () => {
      await result.current.save.mutateAsync({ body: { notes: "stale" }, version: v }).catch(() => undefined);
    });
    await waitFor(() => expect((result.current.save.error as { status?: number } | null)?.status).toBe(412));
    await waitFor(() => expect(result.current.q.data?.notes).toBe("Hold price 30 days"));
  });

  it("reads the pipeline", async () => {
    const { Wrapper } = wrapper();
    const { result } = renderHook(() => usePipeline({}), { wrapper: Wrapper });
    await waitFor(() => expect(result.current.data?.groups).toHaveLength(3));
  });
});
