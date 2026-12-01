"use client";

/**
 * TanStack Query hooks for memory (AI-07). Confirm and reject apply optimistically: the fact changes status in
 * every cached list and leaves lists it no longer matches ("Waiting for review"); rolled back on error.
 */
import { useMutation, useQuery, useQueryClient, type InfiniteData, type QueryKey } from "@tanstack/react-query";
import { useCursorList } from "@/lib/api/core/pagination";
import { memoryApi } from "./adapter";
import { memoryKeys } from "./keys";
import { decided, stillMatches } from "./logic";
import type { Memory, MemoryFilters, MemoryPage } from "./types";

export function useMemoryList(filters: MemoryFilters = {}, options: { enabled?: boolean; limit?: number } = {}) {
  return useCursorList<Memory, MemoryPage>({
    queryKey: memoryKeys.list(filters),
    fetchPage: (cursor, signal) => memoryApi.list(filters, { cursor, limit: options.limit, signal }),
    enabled: options.enabled,
  });
}

/** Facts awaiting confirmation. */
export function useMemoryReview(scope?: MemoryFilters["scope"]) {
  return useMemoryList({ status: "proposed", scope: scope ?? null });
}

export function useMemory(id: string | null | undefined) {
  return useQuery({ queryKey: memoryKeys.detail(id ?? ""), queryFn: ({ signal }) => memoryApi.get(id!, { signal }), enabled: !!id });
}

function useDecide(approved: boolean) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string | null }) => (approved ? memoryApi.confirm(id, note) : memoryApi.reject(id, note)),
    onMutate: async ({ id, note }) => {
      await qc.cancelQueries({ queryKey: memoryKeys.all });
      const snap: [QueryKey, unknown][] = qc.getQueriesData({ queryKey: memoryKeys.all });
      for (const [key, data] of snap) {
        const d = data as InfiniteData<MemoryPage> | undefined;
        if (!d?.pages) continue;
        const filters = ((key as unknown[])[2] ?? {}) as MemoryFilters;
        qc.setQueryData<InfiniteData<MemoryPage>>(key, {
          ...d,
          pages: d.pages.map((p) => ({
            ...p,
            items: p.items.flatMap((m) => {
              if (m.id !== id) return [m];
              const next = decided(m, approved, note?.trim() || null);
              return stillMatches(next, filters) ? [next] : [];
            }),
          })),
        });
      }
      return { snap };
    },
    onError: (_e, _v, ctx) => ctx?.snap.forEach(([k, d]) => qc.setQueryData(k, d)),
    onSuccess: (m) => qc.setQueryData(memoryKeys.detail(m.id), m),
    onSettled: () => Promise.all([qc.invalidateQueries({ queryKey: memoryKeys.all }), qc.invalidateQueries({ queryKey: ["approvals"] }), qc.invalidateQueries({ queryKey: ["parties"] })]),
  });
}

export const useConfirmMemory = () => useDecide(true);
export const useRejectMemory = () => useDecide(false);
