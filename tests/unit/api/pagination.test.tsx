import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { mergeGroupedPages, useCursorList, type CursorPage } from "@/lib/api/core/pagination";

function wrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  }
  return Wrapper;
}

describe("useCursorList", () => {
  it("follows next_cursor until it runs out", async () => {
    const pages: Record<string, CursorPage<number>> = {
      first: { items: [1, 2], next_cursor: "c2" },
      c2: { items: [3, 4], next_cursor: "c3" },
      c3: { items: [5], next_cursor: null },
    };
    const fetchPage = vi.fn(async (cursor: string | null) => pages[cursor ?? "first"]);
    const { result } = renderHook(() => useCursorList<number>({ queryKey: ["t"], fetchPage }), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.items).toEqual([1, 2]));
    expect(result.current.hasMore).toBe(true);
    await act(async () => {
      await result.current.loadMore();
    });
    await waitFor(() => expect(result.current.items).toEqual([1, 2, 3, 4]));
    await act(async () => {
      await result.current.loadMore();
    });
    await waitFor(() => expect(result.current.items).toEqual([1, 2, 3, 4, 5]));
    expect(result.current.hasMore).toBe(false);
    expect(fetchPage.mock.calls.map((c) => c[0])).toEqual([null, "c2", "c3"]);
  });
});

describe("mergeGroupedPages", () => {
  it("merges page slices by group key, keeping order and first-page counts", () => {
    const merged = mergeGroupedPages([
      { groups: [ { key: "planning", label: "Planning", count: 8, items: ["a", "b"] }, { key: "in_transit", label: "In transit", count: 9, items: [] } ] },
      { groups: [ { key: "planning", label: "Planning", count: 8, items: ["c"] }, { key: "in_transit", label: "In transit", count: 9, items: ["d"] } ] },
    ]);
    expect(merged).toEqual([
      { key: "planning", label: "Planning", count: 8, items: ["a", "b", "c"], next_cursor: undefined },
      { key: "in_transit", label: "In transit", count: 9, items: ["d"], next_cursor: undefined },
    ]);
  });
  it("handles pages without groups", () => {
    expect(mergeGroupedPages([{ groups: null }])).toEqual([]);
  });
});
