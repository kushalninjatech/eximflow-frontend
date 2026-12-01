"use client";

/**
 * A mutation with an optimistic cache write and rollback, shared by the products, price-list, purchasing and
 * stock hooks. `apply` edits the cached values of the given keys before the request; on error the snapshot is
 * restored (the screen shows its rollback toast from `error`); afterwards the `invalidate` prefixes refetch.
 */
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { useIdempotencyKey } from "@/lib/api/core/mutations";

export interface OptimisticTarget<V> {
  key: QueryKey;
  /** The next cached value; return the old one (or undefined) to leave it. */
  apply: (old: unknown, vars: V) => unknown;
}

export interface OptimisticOptions<T, V> {
  mutationFn: (vars: V, idempotencyKey: string) => Promise<T>;
  /** Cache entries to update before the request (exact keys). */
  optimistic?: (vars: V) => OptimisticTarget<V>[];
  /** Query-key prefixes to refetch when the write settles. */
  invalidate: (vars: V, data?: T) => QueryKey[];
  /** Write the server's answer straight into the cache (e.g. the detail) before refetching. */
  onData?: (data: T, vars: V, set: (key: QueryKey, value: unknown) => void) => void;
}

export function useOptimisticMutation<T, V>(opts: OptimisticOptions<T, V>) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation<T, Error, V, { snapshots: [QueryKey, unknown][] }>({
    mutationFn: (vars) => opts.mutationFn(vars, idem.key()),
    onMutate: async (vars) => {
      const targets = opts.optimistic?.(vars) ?? [];
      const snapshots: [QueryKey, unknown][] = [];
      for (const t of targets) {
        await client.cancelQueries({ queryKey: t.key, exact: true });
        const old = client.getQueryData(t.key);
        snapshots.push([t.key, old]);
        if (old !== undefined) client.setQueryData(t.key, t.apply(old, vars));
      }
      return { snapshots };
    },
    onError: (_err, _vars, ctx) => {
      for (const [key, value] of ctx?.snapshots ?? []) client.setQueryData(key, value);
    },
    onSuccess: (data, vars) => {
      idem.reset();
      opts.onData?.(data, vars, (key, value) => client.setQueryData(key, value));
    },
    onSettled: async (data, _err, vars) => {
      await Promise.all(opts.invalidate(vars, data).map((queryKey) => client.invalidateQueries({ queryKey })));
    },
  });
}
