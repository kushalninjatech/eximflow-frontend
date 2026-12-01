"use client";

/**
 * Optimistic-update plumbing shared by the customs, LC and bank-submission hooks: snapshot the queries a write
 * touches, patch them, and roll back on error (the screen shows the rollback toast).
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";

export interface Snapshot {
  entries: [QueryKey, unknown][];
}

/** Cancel in-flight fetches for `keys` and remember their data. */
export async function snapshot(client: QueryClient, keys: readonly QueryKey[]): Promise<Snapshot> {
  await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
  const entries: [QueryKey, unknown][] = [];
  for (const queryKey of keys) for (const [k, v] of client.getQueriesData({ queryKey })) entries.push([k, v]);
  return { entries };
}

export function rollback(client: QueryClient, snap: Snapshot | undefined): void {
  for (const [k, v] of snap?.entries ?? []) client.setQueryData(k, v);
}

/** Patch every cached query under `key` whose data passes `is`. */
export function patchQueries<T>(client: QueryClient, key: QueryKey, is: (data: unknown) => data is T, patch: (data: T) => T): void {
  for (const [k, v] of client.getQueriesData({ queryKey: key })) if (is(v)) client.setQueryData(k, patch(v));
}

/** Patch items inside cached cursor pages (`{pages: [{items}]}`) under `key`. */
export function patchInPages<T extends { id: string }>(client: QueryClient, key: QueryKey, id: string, patch: (item: T) => T): void {
  for (const [k, v] of client.getQueriesData<{ pages: { items: T[] }[] }>({ queryKey: key })) {
    if (!v || !Array.isArray((v as { pages?: unknown }).pages)) continue;
    client.setQueryData(k, { ...v, pages: v.pages.map((p) => ({ ...p, items: p.items.map((it) => (it.id === id ? patch(it) : it)) })) });
  }
}

export async function invalidateAll(client: QueryClient, keys: readonly QueryKey[]): Promise<void> {
  await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
}
