/**
 * TanStack Query cache helpers shared by the risk, claims, share-link and portal hooks: snapshot + rollback for
 * optimistic updates, and patching a record inside every cached infinite list page.
 */
import type { InfiniteData, QueryClient, QueryKey } from "@tanstack/react-query";

export type Snapshot = [QueryKey, unknown][];

/** Cancel in-flight fetches for `keys` and remember what the cache holds now. */
export async function snapshot(qc: QueryClient, ...keys: readonly (readonly unknown[])[]): Promise<Snapshot> {
  await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey })));
  return keys.flatMap((queryKey) => qc.getQueriesData({ queryKey }));
}

export function rollback(qc: QueryClient, snap: Snapshot | undefined): void {
  snap?.forEach(([key, data]) => qc.setQueryData(key, data));
}

export function invalidate(qc: QueryClient, ...keys: readonly (readonly unknown[])[]): Promise<void[]> {
  return Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

/** Apply `fn` to every row of every cached cursor list under `listKey`; return null to drop the row. */
export function patchLists<T>(qc: QueryClient, listKey: readonly unknown[], fn: (row: T) => T | null): void {
  qc.setQueriesData<InfiniteData<{ items: T[]; next_cursor: string | null }>>({ queryKey: listKey }, (data) =>
    data?.pages ? { ...data, pages: data.pages.map((pg) => ({ ...pg, items: pg.items.map(fn).filter((r): r is T => r !== null) })) } : data,
  );
}

/** Drop `undefined` values so a partial patch never blanks a field optimistically. */
export function defined<T extends object>(patch: T): Partial<T> {
  return Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<T>;
}
