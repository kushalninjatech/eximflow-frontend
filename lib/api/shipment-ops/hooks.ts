"use client";

/**
 * Mutation plumbing for the shipment-ops hooks: optimistic cache edits with rollback, one Idempotency-Key per
 * logical create, the shipment's latest ETag kept per shipment (so the next write sends a fresh If-Match), and
 * refetching the shipment domain afterwards (the shipment record, its tabs and cut-offs all live under it).
 */
import { useMutation, useQuery, useQueryClient, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import type { Versioned } from "./adapter";

export const SHIPMENTS_DOMAIN: QueryKey = ["shipments"];

/** Where the latest shipment ETag from a shipment-ops write is kept. */
export const shipmentEtagKey = (shipmentId: string): QueryKey => ["shipments", "ops-etag", shipmentId];

/** The shipment's ETag after the last write made here (null until one happens). Use as `ifMatch` fallback. */
export function useShipmentOpsEtag(shipmentId: string): string | null {
  const { data } = useQuery({ queryKey: shipmentEtagKey(shipmentId), queryFn: () => null as string | null, enabled: false, staleTime: Infinity });
  return data ?? null;
}

interface Optimistic<V> {
  key: (vars: V) => QueryKey;
  apply: (old: unknown, vars: V) => unknown;
}

export interface OpsMutationConfig<V, D> {
  shipmentId: string;
  mutationFn: (vars: V, ctx: { idempotencyKey: string | undefined }) => Promise<Versioned<D>>;
  /** POSTs that create something: keep one Idempotency-Key until it succeeds. */
  create?: boolean;
  optimistic?: Optimistic<V> | Optimistic<V>[];
  /** Write the server's answer into the cache before refetching. */
  settle?: (qc: QueryClient, data: D, vars: V) => void;
  /** Extra keys to refetch besides the shipment domain (documents, approvals, messages…). */
  invalidate?: (vars: V, data: D) => QueryKey[];
}

type Snapshot = [QueryKey, unknown][];

export function useOpsMutation<V, D>(cfg: OpsMutationConfig<V, D>) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  const optimistic = cfg.optimistic ? (Array.isArray(cfg.optimistic) ? cfg.optimistic : [cfg.optimistic]) : [];
  return useMutation<Versioned<D>, Error, V, Snapshot>({
    mutationFn: (vars) => cfg.mutationFn(vars, { idempotencyKey: cfg.create ? idem.key() : undefined }),
    onMutate: async (vars) => {
      const snap: Snapshot = [];
      for (const o of optimistic) {
        const key = o.key(vars);
        await qc.cancelQueries({ queryKey: key });
        snap.push(...qc.getQueriesData({ queryKey: key }));
        qc.setQueriesData({ queryKey: key }, (old: unknown) => (old === undefined ? old : o.apply(old, vars)));
      }
      return snap;
    },
    onError: (_err, _vars, snap) => {
      snap?.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSuccess: async (res, vars) => {
      idem.reset();
      if (res.etag) qc.setQueryData(shipmentEtagKey(cfg.shipmentId), res.etag);
      cfg.settle?.(qc, res.data, vars);
      const keys = [SHIPMENTS_DOMAIN, ...(cfg.invalidate?.(vars, res.data) ?? [])];
      await Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey, predicate: (q) => q.queryKey[1] !== "ops-etag" })));
    },
  });
}

/** Replace one item (by id) in a cached array. */
export function patchById<T extends { id: string }>(old: unknown, id: string, fn: (x: T) => T): unknown {
  return Array.isArray(old) ? (old as T[]).map((x) => (x.id === id ? fn(x) : x)) : old;
}
