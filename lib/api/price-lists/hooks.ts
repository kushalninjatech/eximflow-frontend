"use client";

/** TanStack Query hooks for price lists (PRL-01…PRL-04) and the price lookup (QUO-02). */
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCursorList } from "@/lib/api/core/pagination";
import { productKeys } from "@/lib/api/products";
import { useOptimisticMutation } from "@/lib/api/products/optimistic";
import { priceListKeys, priceListsApi } from "./index";
import { toLinesWrite, type GridRow } from "./logic";
import type {
  BulkUpdate,
  BulkUpdateResult,
  PriceListClone,
  PriceListCreate,
  PriceListDetail,
  PriceListPage,
  PriceListQuery,
  PriceListRead,
  PriceListStatus,
  PriceListUpdate,
  PriceLookupQuery,
} from "./types";

const ALL = priceListKeys.all;

/** PRL-01. */
export function usePriceLists(query: PriceListQuery = {}, options: { enabled?: boolean } = {}) {
  return useCursorList<PriceListRead, PriceListPage>({
    queryKey: priceListKeys.list(query),
    fetchPage: (cursor, signal) => priceListsApi().list({ ...query, cursor }, signal),
    enabled: options.enabled,
  });
}

/** PRL-02. */
export function usePriceList(id: string | null | undefined) {
  return useQuery({ queryKey: priceListKeys.detail(id ?? ""), queryFn: ({ signal }) => priceListsApi().get(id!, signal), enabled: !!id });
}

export function useCreatePriceList() {
  return useOptimisticMutation<PriceListDetail, PriceListCreate>({
    mutationFn: (body, idempotencyKey) => priceListsApi().create(body, { idempotencyKey }),
    invalidate: () => [ALL],
  });
}

/** Header edits (name, validity, buyers, countries, notes, status). Optimistic on the detail. */
export function useUpdatePriceList(id: string) {
  return useOptimisticMutation<PriceListDetail, { body: PriceListUpdate; version: number }>({
    mutationFn: ({ body, version }) => priceListsApi().update(id, body, version),
    optimistic: ({ body }) => [
      {
        key: priceListKeys.detail(id),
        apply: (old) => {
          const o = old as PriceListDetail;
          const { buyer_ids: _b, ...rest } = body;
          void _b;
          const clean = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined && v !== null));
          return { ...o, ...clean, status_label: body.status ? STATUS_LABEL[body.status] : o.status_label };
        },
      },
    ],
    onData: (data, _v, set) => set(priceListKeys.detail(id), data),
    invalidate: () => [ALL],
  });
}

const STATUS_LABEL: Record<PriceListStatus, string> = { draft: "Draft", active: "Active", inactive: "Inactive" };

/** The grid save (whole grid). Optimistic: the detail shows the saved rows; the server's ids arrive after. */
export function useSavePriceListLines(id: string) {
  return useOptimisticMutation<PriceListDetail, { rows: GridRow[]; version: number }>({
    mutationFn: ({ rows, version }) => priceListsApi().saveLines(id, { lines: toLinesWrite(rows) }, version),
    optimistic: ({ rows }) => [
      {
        key: priceListKeys.detail(id),
        apply: (old) => {
          const o = old as PriceListDetail;
          const lines = rows
            .filter((r) => r.product_id)
            .map((r, position) => ({
              id: r.key,
              product_id: r.product_id!,
              sku: r.sku,
              product_name: r.product_name,
              product_archived: r.product_archived,
              packing_id: r.packing_id,
              packing_name: r.packing_name,
              unit: r.unit,
              moq: r.moq || null,
              unit_price: r.unit_price,
              breaks: r.breaks,
              position,
              notes: r.notes || null,
            }));
          return { ...o, lines, line_count: lines.length };
        },
      },
    ],
    onData: (data, _v, set) => set(priceListKeys.detail(id), data),
    invalidate: () => [ALL],
  });
}

/** PRL-03 preview: no write, no cache change; call as often as the dialog changes. */
export function useBulkPricePreview(id: string, body: Omit<BulkUpdate, "preview"> | null) {
  return useQuery({
    queryKey: [...priceListKeys.detail(id), "bulk-preview", body],
    queryFn: () => priceListsApi().bulkUpdate(id, { ...body!, preview: true }, null),
    enabled: !!body,
    placeholderData: keepPreviousData,
    retry: false,
  });
}

/** PRL-03 apply (needs the list's version). */
export function useApplyBulkUpdate(id: string) {
  return useOptimisticMutation<BulkUpdateResult, { body: Omit<BulkUpdate, "preview">; version: number }>({
    mutationFn: ({ body, version }) => priceListsApi().bulkUpdate(id, { ...body, preview: false }, version),
    invalidate: () => [ALL],
  });
}

/** PRL-04. */
export function useClonePriceList(id: string) {
  return useOptimisticMutation<PriceListDetail, PriceListClone>({
    mutationFn: (body, idempotencyKey) => priceListsApi().clone(id, body, { idempotencyKey }),
    invalidate: () => [ALL],
  });
}

export function useArchivePriceList(id: string) {
  return useOptimisticMutation<void, { version: number }>({
    mutationFn: ({ version }) => priceListsApi().archive(id, version),
    optimistic: () => [{ key: priceListKeys.detail(id), apply: (old) => ({ ...(old as PriceListDetail), archived_at: new Date().toISOString() }) }],
    // A packing freed from its last live list may now be archived.
    invalidate: () => [ALL, productKeys.all],
  });
}

export function useRestorePriceList(id: string) {
  return useOptimisticMutation<PriceListDetail, void>({
    mutationFn: () => priceListsApi().restore(id),
    optimistic: () => [{ key: priceListKeys.detail(id), apply: (old) => ({ ...(old as PriceListDetail), archived_at: null }) }],
    invalidate: () => [ALL, productKeys.all],
  });
}

/** QUO-02 pre-fill and the editor's "what does this buyer pay" check. */
export function usePriceLookup(query: PriceLookupQuery | null) {
  return useQuery({
    queryKey: priceListKeys.lookup(query ?? { product: "" }),
    queryFn: ({ signal }) => priceListsApi().lookup(query!, signal),
    enabled: !!query?.product,
    placeholderData: keepPreviousData,
  });
}
