"use client";

/**
 * Packing-list hooks (SHP-11). The builder edits rows locally (GridEditor) and saves the whole list; the
 * server's answer (totals, checks) replaces the cache. Finalize drafts the PL document and its approval.
 */
import { useQuery } from "@tanstack/react-query";
import type { WriteOpts } from "@/lib/api/shipment-ops/adapter";
import { useOpsMutation } from "@/lib/api/shipment-ops/hooks";
import { packingListsApi } from "./adapter";
import { packingListKey } from "./keys";
import type { PackingList, PackingListFinalized, PackingListWrite } from "./types";

export { packingListKey };

export function usePackingList(shipmentId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: packingListKey(shipmentId),
    queryFn: ({ signal }) => packingListsApi.get(shipmentId, signal),
    enabled: options.enabled ?? !!shipmentId,
  });
}

export function useSavePackingList(shipmentId: string) {
  return useOpsMutation<{ body: PackingListWrite; opts?: WriteOpts }, PackingList>({
    shipmentId,
    mutationFn: ({ body, opts }) => packingListsApi.save(shipmentId, body, opts),
    optimistic: {
      key: () => packingListKey(shipmentId),
      apply: (old, { body }) => (old ? { ...(old as PackingList), status: "draft", exists: true, shipping_marks: body.shipping_marks ?? null, notes: body.notes ?? null } : old),
    },
    settle: (qc, data) => qc.setQueryData(packingListKey(shipmentId), data),
  });
}

export function useFinalizePackingList(shipmentId: string) {
  return useOpsMutation<{ opts?: WriteOpts }, PackingListFinalized>({
    shipmentId,
    mutationFn: ({ opts }) => packingListsApi.finalize(shipmentId, opts),
    optimistic: { key: () => packingListKey(shipmentId), apply: (old) => (old ? { ...(old as PackingList), status: "final" } : old) },
    settle: (qc, data) => qc.setQueryData(packingListKey(shipmentId), data.packing_list),
    invalidate: () => [["documents"], ["generated-documents"], ["approvals"]],
  });
}
