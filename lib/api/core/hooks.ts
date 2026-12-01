"use client";

/**
 * TanStack Query hooks over the typed operations (`callOp`). A screen that needs nothing domain-specific can use
 * these directly; domain modules wrap them (`useParties = (q) => useOp("list_parties", { query: q })`).
 *
 *   const { data } = useOp("me");
 *   const list = useInfiniteOp("list_parties", { query: { q } });          // list.items, list.loadMore()
 *   const save = useOpMutation("update_party", { invalidate: ["parties"] });
 *   save.mutate({ path: { party_id }, body, ifMatch: etagOf(party) });
 */
import { useMutation, useQuery, useQueryClient, type UseMutationOptions, type UseQueryOptions } from "@tanstack/react-query";
import { callOpLoose, opKey, opMeta, type OperationId, type OpInit, type OpResult } from "./ops";
import { useCursorList, type CursorPage } from "./pagination";
import { useIdempotencyKey } from "./mutations";

type QueryOpts<K extends OperationId> = Omit<UseQueryOptions<OpResult<K>, Error, OpResult<K>, readonly unknown[]>, "queryKey" | "queryFn">;

export function useOp<K extends OperationId>(id: K, init?: OpInit<K>, options?: QueryOpts<K>) {
  return useQuery({
    queryKey: opKey(id, init),
    queryFn: ({ signal }) => callOpLoose(id, { ...init, signal }) as Promise<OpResult<K>>,
    ...options,
  });
}

type ItemOf<R> = R extends { items: (infer T)[] } ? T : never;

/** Cursor-paginated list operation (`?cursor=&limit=` → `{items, next_cursor}`) as an infinite list. */
export function useInfiniteOp<K extends OperationId>(id: K, init?: OpInit<K>, options: { enabled?: boolean; staleTime?: number; limit?: number } = {}) {
  type R = OpResult<K> & CursorPage<ItemOf<OpResult<K>>>;
  return useCursorList<ItemOf<OpResult<K>>, R>({
    queryKey: [...opKey(id, init), "infinite"],
    fetchPage: (cursor, signal) => {
      const query = { ...(init?.query as Record<string, unknown> | undefined), ...(cursor ? { cursor } : {}), ...(options.limit ? { limit: options.limit } : {}) };
      return callOpLoose(id, { ...init, query, signal }) as Promise<R>;
    },
    enabled: options.enabled,
    staleTime: options.staleTime,
  });
}

export interface OpMutationOptions<K extends OperationId> extends Omit<UseMutationOptions<OpResult<K>, Error, OpInit<K>>, "mutationFn"> {
  /** Query key prefixes to invalidate after success. Defaults to the operation's own domain. */
  invalidate?: readonly (readonly unknown[] | string)[];
}

/**
 * A write. POSTs keep one Idempotency-Key per logical create until it succeeds (a retry after a network error is
 * applied once); afterwards the domain (or `invalidate`) is refetched.
 */
export function useOpMutation<K extends OperationId>(id: K, options: OpMutationOptions<K> = {}) {
  const client = useQueryClient();
  const idem = useIdempotencyKey();
  const { invalidate, onSuccess, ...rest } = options;
  const meta = opMeta(id);
  return useMutation<OpResult<K>, Error, OpInit<K>>({
    mutationFn: (init) =>
      callOpLoose(id, { ...init, idempotencyKey: init?.idempotencyKey ?? (meta.method === "POST" ? idem.key() : undefined) }) as Promise<OpResult<K>>,
    ...rest,
    onSuccess: async (data, vars, ctx, mctx) => {
      idem.reset();
      const keys = invalidate ?? [meta.domain];
      await Promise.all(keys.map((k) => client.invalidateQueries({ queryKey: typeof k === "string" ? [k] : k })));
      await onSuccess?.(data, vars, ctx, mctx);
    },
  });
}
