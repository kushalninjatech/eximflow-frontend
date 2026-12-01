"use client";

/**
 * Query plumbing shared by the money hooks: domain key prefixes, the cross-domain invalidation map (an allocation
 * changes invoices, payments, realisations…), and one mutation helper with idempotency keys and optimistic patches
 * that roll back when the server refuses.
 */
import { useMutation, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useIdempotencyKey } from "@/lib/api/core/mutations";

import { AFFECTS } from "./keys";

export { AFFECTS, MONEY_DOMAINS } from "./keys";

export function invalidateKeys(qc: QueryClient, keys: readonly QueryKey[]): Promise<unknown> {
  return Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
}

export type Snapshot = [QueryKey, unknown][];

/** Snapshot every cached query under `prefix`, apply `patch` to each, return the snapshot for rollback. */
export function patchQueries<T>(qc: QueryClient, prefix: QueryKey, patch: (data: T, key: QueryKey) => T): Snapshot {
  const snap = qc.getQueriesData<T>({ queryKey: prefix });
  for (const [key, data] of snap) if (data !== undefined) qc.setQueryData<T>(key, patch(data, key));
  return snap as Snapshot;
}

export function rollback(qc: QueryClient, snap: Snapshot | undefined): void {
  for (const [key, data] of snap ?? []) qc.setQueryData(key, data);
}

export interface MoneyMutationOptions<V, R> {
  /** `idempotencyKey` is set for creates (one per logical create until it succeeds). */
  mutationFn: (vars: V, idempotencyKey?: string) => Promise<R>;
  /** Kinds of records the write changes (see AFFECTS), refreshed after it settles. */
  affects: readonly (keyof typeof AFFECTS)[];
  /** Send an Idempotency-Key (creates). */
  idempotent?: boolean;
  /** Patch the cache before the server answers; the returned snapshot is restored on error. */
  optimistic?: (qc: QueryClient, vars: V) => Snapshot;
  /** Put the server's answer in the cache (e.g. the record's detail) before refetching. */
  onSuccess?: (qc: QueryClient, result: R, vars: V) => void;
}

export function useMoneyMutation<V, R>(o: MoneyMutationOptions<V, R>) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation<R, Error, V, { snap?: Snapshot }>({
    mutationFn: (vars) => o.mutationFn(vars, o.idempotent ? idem.key() : undefined),
    onMutate: async (vars) => {
      if (!o.optimistic) return {};
      const keys = o.affects.flatMap((a) => AFFECTS[a] ?? []);
      await Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey })));
      return { snap: o.optimistic(qc, vars) };
    },
    onError: (_err, _vars, ctx) => rollback(qc, ctx?.snap),
    onSuccess: (result, vars) => {
      if (o.idempotent) idem.reset();
      o.onSuccess?.(qc, result, vars);
    },
    onSettled: () => invalidateKeys(qc, o.affects.flatMap((a) => AFFECTS[a] ?? [])),
  });
}
