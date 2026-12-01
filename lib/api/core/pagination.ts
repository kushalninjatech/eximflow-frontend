"use client";

import { useInfiniteQuery, type QueryKey } from "@tanstack/react-query";
import { useMemo } from "react";

/** Every list endpoint: `?cursor=&limit=` → `{items, next_cursor}`. */
export interface CursorPage<T> {
  items: T[];
  next_cursor?: string | null;
}

export const DEFAULT_PAGE_SIZE = 50;

export interface CursorListOptions<P> {
  queryKey: QueryKey;
  /** Fetch one page; `cursor` is null for the first. */
  fetchPage: (cursor: string | null, signal: AbortSignal) => Promise<P>;
  enabled?: boolean;
  staleTime?: number;
}

/**
 * Cursor pagination as a TanStack infinite query: `items` is every page so far, `loadMore()` fetches the next.
 * Pair it with `<LoadMore list={…} />` (components/patterns/list) for the button / auto-load sentinel.
 */
export function useCursorList<T, P extends CursorPage<T> = CursorPage<T>>({ queryKey, fetchPage, enabled = true, staleTime }: CursorListOptions<P>) {
  const query = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam, signal }) => fetchPage(pageParam, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last: P) => last.next_cursor ?? undefined,
    enabled,
    staleTime,
  });
  const pages = query.data?.pages;
  const items = useMemo(() => (pages ?? []).flatMap((p) => p.items), [pages]);
  return {
    query,
    items,
    pages: pages ?? [],
    /** First page as the server sent it (counts, totals and other envelope fields live here). */
    first: pages?.[0],
    hasMore: !!query.hasNextPage,
    loadMore: () => (query.hasNextPage && !query.isFetchingNextPage ? query.fetchNextPage() : undefined),
    isLoadingMore: query.isFetchingNextPage,
  };
}

export type CursorList<T, P extends CursorPage<T> = CursorPage<T>> = ReturnType<typeof useCursorList<T, P>>;

/** One group of a `group_by` response: totals for the whole list, items for this page. */
export interface PageGroup<T> {
  key: string;
  label: string;
  count: number;
  items: T[];
  next_cursor?: string | null;
}

/**
 * Lists whose pages each carry a slice of every group (e.g. `GET /shipments?group_by=phase`): merge the pages
 * into one set of groups in the server's order, keeping the first page's counts (they cover the whole list).
 */
export function mergeGroupedPages<T>(pages: { groups?: PageGroup<T>[] | null }[]): PageGroup<T>[] {
  const out = new Map<string, PageGroup<T>>();
  for (const page of pages) {
    for (const g of page.groups ?? []) {
      const prev = out.get(g.key);
      if (prev) out.set(g.key, { ...prev, items: [...prev.items, ...g.items], next_cursor: g.next_cursor ?? prev.next_cursor });
      else out.set(g.key, { ...g, items: [...g.items] });
    }
  }
  return [...out.values()];
}
