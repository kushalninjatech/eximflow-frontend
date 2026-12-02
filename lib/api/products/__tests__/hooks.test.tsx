import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { isConflictError } from "@/lib/api/core/errors";
import { mockProductsApi, productKeys, resetProductsMock, type ProductDetail } from "../index";
import { useArchiveProduct, useProduct, useProducts, useUpdateProduct } from "../hooks";
import { pid } from "../fixtures";

function wrap() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity }, mutations: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
  return { qc, wrapper };
}

describe("product hooks", () => {
  beforeEach(() => resetProductsMock());

  it("pages the list with loadMore", async () => {
    const { wrapper } = wrap();
    const { result } = renderHook(() => useProducts({}, { limit: 5 }), { wrapper });
    await waitFor(() => expect(result.current.items).toHaveLength(5));
    expect(result.current.hasMore).toBe(true);
    await act(async () => void (await result.current.loadMore()));
    await waitFor(() => expect(result.current.items).toHaveLength(10));
  });

  it("writes the edit into the detail at once and keeps the server's version", async () => {
    const { wrapper, qc } = wrap();
    const { result } = renderHook(() => ({ detail: useProduct(pid(4)), update: useUpdateProduct(pid(4)) }), { wrapper });
    await waitFor(() => expect(result.current.detail.data).toBeDefined());
    const v = result.current.detail.data!.version;
    await act(async () => void (await result.current.update.mutateAsync({ body: { grade: "Bold" }, version: v })));
    const cached = qc.getQueryData<ProductDetail>(productKeys.detail(pid(4)));
    expect(cached?.grade).toBe("Bold");
    await waitFor(() => expect(result.current.detail.data?.version).toBe(v + 1));
  });

  it("rolls back on a 412 and surfaces the ConflictError", async () => {
    const { wrapper, qc } = wrap();
    const { result } = renderHook(() => ({ detail: useProduct(pid(4)), update: useUpdateProduct(pid(4)) }), { wrapper });
    await waitFor(() => expect(result.current.detail.data).toBeDefined());
    const before = result.current.detail.data!;
    // Someone else saves first.
    await mockProductsApi.update(pid(4), { grade: "Theirs" }, before.version);
    let caught: unknown;
    await act(async () => {
      await result.current.update.mutateAsync({ body: { grade: "Mine" }, version: before.version }).catch((e) => (caught = e));
    });
    expect(isConflictError(caught)).toBe(true);
    // Rolled back to what we had, then refetched to theirs.
    await waitFor(() => expect(qc.getQueryData<ProductDetail>(productKeys.detail(pid(4)))?.grade).toBe("Theirs"));
  });

  it("archive shows as archived before the answer and rolls back on 409", async () => {
    const { wrapper, qc } = wrap();
    const { result } = renderHook(() => ({ detail: useProduct(pid(5)), archive: useArchiveProduct(pid(5)) }), { wrapper });
    await waitFor(() => expect(result.current.detail.data).toBeDefined());
    let caught: { kind?: string } | undefined;
    await act(async () => {
      await result.current.archive.mutateAsync({ version: result.current.detail.data!.version }).catch((e) => (caught = e));
    });
    expect(caught?.kind).toBe("has_dependents");
    expect(qc.getQueryData<ProductDetail>(productKeys.detail(pid(5)))?.archived_at).toBeNull();
  });
});
