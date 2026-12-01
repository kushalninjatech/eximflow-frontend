"use client";

/** TanStack Query hooks for goods receipts, stock, lots, allocations and inspections (all MOCK endpoints). */
import { useQuery } from "@tanstack/react-query";
import { useCursorList } from "@/lib/api/core/pagination";
import { useOptimisticMutation } from "@/lib/api/products/optimistic";
import { purchasingKeys } from "@/lib/api/purchasing";
import { stockApi, stockKeys } from "./index";
import { qcFromInspection } from "./logic";
import type { AllocationCreate, GoodsReceipt, GoodsReceiptCreate, Inspection, InspectionCreate, Lot, LotCreate, LotDetail, LotQuery, LotUpdate, Page, ReceiptQuery, StockQuery } from "./types";

const PO_DETAILS = ["orders", "get_purchase_order"] as const;

export function useWarehouses() {
  return useQuery({ queryKey: stockKeys.warehouses, queryFn: ({ signal }) => stockApi().warehouses(signal), staleTime: 5 * 60_000 });
}

/** The PO record's Receipts tab and the receipts list. */
export function useGoodsReceipts(query: ReceiptQuery = {}, options: { enabled?: boolean } = {}) {
  return useCursorList<GoodsReceipt, Page<GoodsReceipt>>({
    queryKey: stockKeys.receipts(query),
    fetchPage: (cursor, signal) => stockApi().receipts({ ...query, cursor }, signal),
    enabled: options.enabled,
  });
}

export function useGoodsReceipt(id: string | null | undefined) {
  return useQuery({ queryKey: stockKeys.receipt(id ?? ""), queryFn: ({ signal }) => stockApi().receipt(id!, signal), enabled: !!id });
}

/** GRN-01. */
export function useCreateGoodsReceipt() {
  return useOptimisticMutation<GoodsReceipt, GoodsReceiptCreate>({
    mutationFn: (body, idempotencyKey) => stockApi().createReceipt(body, { idempotencyKey }),
    invalidate: (body) => [stockKeys.all, purchasingKeys.detail(body.purchase_order_id), PO_DETAILS],
  });
}

export function useUpdateGoodsReceipt(id: string) {
  return useOptimisticMutation<GoodsReceipt, { body: { notes?: string | null; received_on?: string }; version: number }>({
    mutationFn: ({ body, version }) => stockApi().updateReceipt(id, body, version),
    optimistic: ({ body }) => [{ key: stockKeys.receipt(id), apply: (old) => ({ ...(old as GoodsReceipt), ...body }) }],
    invalidate: () => [stockKeys.all],
  });
}

export function useReverseGoodsReceipt(id: string) {
  return useOptimisticMutation<GoodsReceipt, { reason: string; version: number }>({
    mutationFn: ({ reason, version }) => stockApi().reverseReceipt(id, reason, version),
    optimistic: ({ reason }) => [{ key: stockKeys.receipt(id), apply: (old) => ({ ...(old as GoodsReceipt), status: "reversed", reversal_reason: reason }) }],
    invalidate: () => [stockKeys.all, PO_DETAILS],
  });
}

/** STK-01. */
export function useStock(query: StockQuery = {}) {
  return useQuery({ queryKey: stockKeys.summary(query), queryFn: ({ signal }) => stockApi().stock(query, signal) });
}

export function useLots(query: LotQuery = {}, options: { enabled?: boolean } = {}) {
  return useCursorList<Lot, Page<Lot>>({
    queryKey: stockKeys.lots(query),
    fetchPage: (cursor, signal) => stockApi().lots({ ...query, cursor }, signal),
    enabled: options.enabled,
  });
}

/** STK-02. */
export function useLot(id: string | null | undefined) {
  return useQuery({ queryKey: stockKeys.lot(id ?? ""), queryFn: ({ signal }) => stockApi().lot(id!, signal), enabled: !!id });
}

export function useCreateLot() {
  return useOptimisticMutation<LotDetail, LotCreate>({
    mutationFn: (body, idempotencyKey) => stockApi().createLot(body, { idempotencyKey }),
    invalidate: () => [stockKeys.all],
  });
}

/** QC status, dates, CoA results (QC-02). Optimistic on the lot. */
export function useUpdateLot(id: string) {
  return useOptimisticMutation<LotDetail, { body: LotUpdate; version: number }>({
    mutationFn: ({ body, version }) => stockApi().updateLot(id, body, version),
    optimistic: ({ body }) => [{ key: stockKeys.lot(id), apply: (old) => ({ ...(old as LotDetail), ...Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined)) }) }],
    onData: (data, _v, set) => set(stockKeys.lot(id), data),
    invalidate: () => [stockKeys.all],
  });
}

/** STK-03 reserve (one lot at a time; the dialog may call it per FEFO pick). */
export function useAllocateLot(lotId: string) {
  return useOptimisticMutation<LotDetail, AllocationCreate>({
    mutationFn: (body, idempotencyKey) => stockApi().allocate(lotId, body, { idempotencyKey }),
    onData: (data, _v, set) => set(stockKeys.lot(lotId), data),
    invalidate: () => [stockKeys.all],
  });
}

export function useDeallocateLot(lotId: string) {
  return useOptimisticMutation<LotDetail, { allocationId: string }>({
    mutationFn: ({ allocationId }) => stockApi().deallocate(lotId, allocationId),
    optimistic: ({ allocationId }) => [
      {
        key: stockKeys.lot(lotId),
        apply: (old) => {
          const l = old as LotDetail;
          return { ...l, allocations: l.allocations.filter((a) => a.id !== allocationId) };
        },
      },
    ],
    onData: (data, _v, set) => set(stockKeys.lot(lotId), data),
    invalidate: () => [stockKeys.all],
  });
}

export function useInspections(lotId?: string | null) {
  return useQuery({ queryKey: stockKeys.inspections(lotId), queryFn: ({ signal }) => stockApi().inspections({ lot_id: lotId ?? null }, signal) });
}

/** QC-01: the result sets each lot's QC status. */
export function useCreateInspection() {
  return useOptimisticMutation<Inspection, InspectionCreate>({
    mutationFn: (body, idempotencyKey) => stockApi().createInspection(body, { idempotencyKey }),
    optimistic: (body) => body.lot_ids.map((id) => ({ key: stockKeys.lot(id), apply: (old: unknown) => ({ ...(old as LotDetail), qc_status: qcFromInspection(body.result) }) })),
    invalidate: () => [stockKeys.all],
  });
}
