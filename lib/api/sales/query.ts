"use client";

/**
 * Query plumbing shared by the sales hooks. Every sales operation lives under `/orders/…`, so its
 * query keys start with "orders" (`opKey`): one prefix refreshes lists, records, boards and the
 * pipeline after a write or a live update.
 */
import type { QueryClient, QueryKey } from "@tanstack/react-query";

export const SALES_DOMAIN = ["orders"] as const;

export function invalidateSales(qc: QueryClient, extra: readonly QueryKey[] = []) {
  return Promise.all([qc.invalidateQueries({ queryKey: SALES_DOMAIN }), ...extra.map((k) => qc.invalidateQueries({ queryKey: k }))]);
}

interface BoardLike<T> {
  group_by: string;
  groups: { key: string; label: string; count: number; items: T[]; totals: { amount: string; currency: string }[]; next_cursor?: string | null }[];
}

/**
 * Move a card between stage columns at once (optimistic board drop). Counts follow; totals are
 * left for the refetch, which settles them exactly.
 */
export function moveInBoard<T extends { id: string; status: string }>(board: BoardLike<T>, id: string, to: string): BoardLike<T> {
  if (board.group_by !== "stage") return board;
  let moved: T | undefined;
  const groups = board.groups.map((g) => {
    const item = g.items.find((i) => i.id === id);
    if (!item) return g;
    moved = { ...item, status: to };
    return { ...g, count: g.count - 1, items: g.items.filter((i) => i.id !== id) };
  });
  if (!moved) return board;
  const target = groups.find((g) => g.key === to);
  if (!target) return { ...board, groups };
  return { ...board, groups: groups.map((g) => (g === target ? { ...g, count: g.count + 1, items: [moved as T, ...g.items] } : g)) };
}

/** Snapshot every cached query under `prefix` so an optimistic change can be rolled back. */
export async function snapshot(qc: QueryClient, prefix: QueryKey) {
  await qc.cancelQueries({ queryKey: prefix });
  return qc.getQueriesData({ queryKey: prefix });
}

export function rollback(qc: QueryClient, snap: [QueryKey, unknown][] | undefined) {
  snap?.forEach(([key, data]) => qc.setQueryData(key, data));
}

/** Patch a record wherever it is cached: its detail, list pages and board groups. */
export function patchEverywhere<T extends { id: string }>(qc: QueryClient, prefix: QueryKey, id: string, patch: (row: T) => T) {
  for (const [key, data] of qc.getQueriesData<unknown>({ queryKey: prefix })) {
    qc.setQueryData(key, patchValue(data, id, patch));
  }
}

function patchValue<T extends { id: string }>(data: unknown, id: string, patch: (row: T) => T): unknown {
  if (!data || typeof data !== "object") return data;
  const d = data as Record<string, unknown>;
  if (d.id === id) return patch(d as unknown as T);
  if (Array.isArray(d.items)) return { ...d, items: (d.items as T[]).map((r) => (r && r.id === id ? patch(r) : r)) };
  if (Array.isArray(d.groups)) return { ...d, groups: (d.groups as Record<string, unknown>[]).map((g) => patchValue(g, id, patch)) };
  if (Array.isArray(d.pages)) return { ...d, pages: (d.pages as unknown[]).map((p) => patchValue(p, id, patch)) };
  return data;
}
