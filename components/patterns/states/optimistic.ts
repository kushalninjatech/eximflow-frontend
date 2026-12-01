"use client";

/**
 * Optimistic updates with a rollback toast (plan §5.10): the cache changes at once, the request runs, and if it
 * fails the cache goes back and the person sees what happened with "Try again".
 *
 *   const rename = useOptimisticMutation({
 *     queryKey: opKey("get_party", { path: { party_id } }),
 *     mutationFn: (name: string) => callOp("update_party", { path: { party_id }, body: { display_name: name }, ifMatch }),
 *     apply: (party, name) => ({ ...party, display_name: name }),
 *     failure: (err) => t("…couldn't rename…"),
 *   });
 */
import { useMutation, useQueryClient, type QueryKey } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api/core/errors";
import { useToast } from "@/components/ui/toast";
import { patternsT } from "../i18n";

export interface OptimisticOptions<TVars, TData, TCache> {
  /** One key, or several (a list and the record). */
  queryKey: QueryKey | QueryKey[];
  mutationFn: (vars: TVars) => Promise<TData>;
  /** How the cached value looks once this succeeds. Called once per key. */
  apply: (old: TCache, vars: TVars, key: QueryKey) => TCache;
  /** Toast text on failure (default: the error's own message). */
  failure?: (err: unknown, vars: TVars) => string;
  /** Toast on success (optional; e.g. with Undo). */
  success?: (data: TData, vars: TVars) => { text: string; undo?: () => void } | null;
  /** Keys to refetch after it settles (default: the keys above). */
  invalidate?: QueryKey[];
}

function keysOf(k: QueryKey | QueryKey[]): QueryKey[] {
  return Array.isArray(k[0]) ? (k as QueryKey[]) : [k as QueryKey];
}

export function useOptimisticMutation<TVars, TData = unknown, TCache = unknown>(o: OptimisticOptions<TVars, TData, TCache>) {
  const client = useQueryClient();
  const toast = useToast();
  const keys = keysOf(o.queryKey);
  const m = useMutation<TData, unknown, TVars, { snapshots: [QueryKey, unknown][] }>({
    mutationFn: o.mutationFn,
    onMutate: async (vars) => {
      await Promise.all(keys.map((k) => client.cancelQueries({ queryKey: k })));
      const snapshots: [QueryKey, unknown][] = [];
      for (const k of keys) {
        for (const [key, value] of client.getQueriesData<TCache>({ queryKey: k })) {
          snapshots.push([key, value]);
          if (value !== undefined) client.setQueryData<TCache>(key, o.apply(value, vars, key));
        }
      }
      return { snapshots };
    },
    onError: (err, vars, ctx) => {
      for (const [key, value] of ctx?.snapshots ?? []) client.setQueryData(key, value);
      toast(o.failure ? o.failure(err, vars) : patternsT("states.rolledBack", { error: errorMessage(err) }), {
        tone: "block",
        action: { label: patternsT("common.tryAgain"), onClick: () => m.mutate(vars) },
      });
    },
    onSuccess: (data, vars) => {
      const s = o.success?.(data, vars);
      if (s) toast(s.text, s.undo ? { action: { label: patternsT("common.undo"), onClick: s.undo } } : undefined);
    },
    onSettled: () => Promise.all((o.invalidate ?? keys).map((k) => client.invalidateQueries({ queryKey: k }))),
  });
  return m;
}
