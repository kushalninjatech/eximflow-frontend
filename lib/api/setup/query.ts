"use client";

/**
 * TanStack helpers shared by the setup domains: optimistic writes with rollback, list-shape-agnostic cache
 * updaters (plain arrays, `{items}` pages and infinite `{pages:[{items}]}`), and an Idempotency-Key that
 * survives a retry of the same create.
 */
import { useMutation, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useIdempotencyKey } from "@/lib/api/core/mutations";

type ItemsPage<T> = { items: T[]; next_cursor?: string | null };
type Infinite<T> = { pages: ItemsPage<T>[]; pageParams: unknown[] };

function isInfinite<T>(v: unknown): v is Infinite<T> {
  return !!v && typeof v === "object" && Array.isArray((v as Infinite<T>).pages);
}
function isPage<T>(v: unknown): v is ItemsPage<T> {
  return !!v && typeof v === "object" && Array.isArray((v as ItemsPage<T>).items);
}

/** Apply `fn` to the item array inside any cached list shape; other shapes pass through untouched. */
export function mapListData<T>(data: unknown, fn: (items: T[]) => T[]): unknown {
  if (data === undefined || data === null) return data;
  if (Array.isArray(data)) return fn(data as T[]);
  if (isInfinite<T>(data)) {
    // Apply to the flattened list, then cut back into the original page sizes (first page absorbs inserts).
    const all = fn(data.pages.flatMap((p) => p.items));
    const sizes = data.pages.map((p) => p.items.length);
    const delta = all.length - sizes.reduce((a, b) => a + b, 0);
    if (sizes.length) sizes[0] = Math.max(0, sizes[0] + delta);
    let at = 0;
    return { ...data, pages: data.pages.map((p, i) => ({ ...p, items: all.slice(at, (at += sizes[i])) })) };
  }
  if (isPage<T>(data)) return { ...data, items: fn(data.items) };
  return data;
}

/** Replace one record (matched by `id` or a custom key) in every list shape. */
export function replaceIn<T>(data: unknown, next: T, keyOf: (t: T) => string = (t) => (t as { id: string }).id): unknown {
  const k = keyOf(next);
  return mapListData<T>(data, (items) => items.map((i) => (keyOf(i) === k ? next : i)));
}

export function removeFrom<T>(data: unknown, key: string, keyOf: (t: T) => string = (t) => (t as { id: string }).id): unknown {
  return mapListData<T>(data, (items) => items.filter((i) => keyOf(i) !== key));
}

export function prependTo<T>(data: unknown, item: T): unknown {
  return mapListData<T>(data, (items) => [item, ...items]);
}

export interface OptimisticPatch<V> {
  /** Query-key prefix; every cached query under it is patched. */
  key: QueryKey;
  update: (old: unknown, vars: V) => unknown;
}

type Snapshot = [QueryKey, unknown][];

/** Patch caches, returning the snapshot to roll back with. */
export async function applyOptimistic<V>(client: QueryClient, patches: OptimisticPatch<V>[], vars: V): Promise<Snapshot> {
  const snapshot: Snapshot = [];
  for (const p of patches) {
    await client.cancelQueries({ queryKey: p.key });
    for (const [key, data] of client.getQueriesData({ queryKey: p.key })) {
      snapshot.push([key, data]);
      client.setQueryData(key, p.update(data, vars));
    }
  }
  return snapshot;
}

export function rollback(client: QueryClient, snapshot: Snapshot | undefined): void {
  for (const [key, data] of snapshot ?? []) client.setQueryData(key, data);
}

export interface SetupMutationOptions<V, R> {
  mutationFn: (vars: V, ctx: { idempotencyKey: string }) => Promise<R>;
  /** Key prefixes refetched once the write settles (success or failure). */
  invalidate?: (vars: V, result?: R) => QueryKey[];
  optimistic?: OptimisticPatch<V>[];
  onSuccess?: (result: R, vars: V) => void;
}

/**
 * A write with optional optimistic cache patches. On error the caches roll back (the screen shows the
 * rollback toast); on settle the listed prefixes refetch. POSTs reuse one Idempotency-Key until success.
 */
export function useSetupMutation<V, R>({ mutationFn, invalidate, optimistic, onSuccess }: SetupMutationOptions<V, R>) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation<R, Error, V, { snapshot?: Snapshot }>({
    mutationFn: (vars) => mutationFn(vars, { idempotencyKey: idem.key() }),
    onMutate: async (vars) => (optimistic?.length ? { snapshot: await applyOptimistic(client, optimistic, vars) } : {}),
    onError: (_err, _vars, ctx) => rollback(client, ctx?.snapshot),
    onSuccess: (result, vars) => {
      idem.reset();
      onSuccess?.(result, vars);
    },
    onSettled: async (result, _err, vars) => {
      await Promise.all((invalidate?.(vars, result) ?? []).map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });
}
