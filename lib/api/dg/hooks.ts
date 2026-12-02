"use client";

/** DG declaration hooks (SHP-20). Saves use the declaration's own ETag; finalize drafts the DGD and its approval. */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { etagFor } from "@/lib/api/core/etag";
import { useIdempotencyKey } from "@/lib/api/core/mutations";
import { SHIPMENTS_DOMAIN } from "@/lib/api/shipment-ops/hooks";
import { dgApi } from "./adapter";
import { applyDgWrite } from "./logic";
import type { DgDeclaration, DgDeclarationWrite } from "./types";

export const dgDeclarationKey = (shipmentId: string) => ["shipments", "dg-declaration", { path: { shipment_id: shipmentId } }] as const;

export function useDgDeclaration(shipmentId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: dgDeclarationKey(shipmentId),
    queryFn: ({ signal }) => dgApi.get(shipmentId, signal),
    enabled: options.enabled ?? !!shipmentId,
  });
}

export function useSaveDgDeclaration(shipmentId: string) {
  const qc = useQueryClient();
  const key = dgDeclarationKey(shipmentId);
  return useMutation<DgDeclaration, Error, { body: DgDeclarationWrite; ifMatch?: string }, DgDeclaration | undefined>({
    mutationFn: async ({ body, ifMatch }) => {
      const current = qc.getQueryData<DgDeclaration>(key);
      return (await dgApi.save(shipmentId, body, { ifMatch: ifMatch ?? (current ? etagFor(current.version) : undefined) })).data;
    },
    onMutate: async ({ body }) => {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<DgDeclaration>(key);
      if (prev) qc.setQueryData(key, { ...applyDgWrite(prev, body), status: "draft" });
      return prev;
    },
    onError: (_e, _v, prev) => {
      if (prev) qc.setQueryData(key, prev);
    },
    onSuccess: (data) => {
      qc.setQueryData(key, data);
    },
  });
}

export function useFinalizeDgDeclaration(shipmentId: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useMutation({
    mutationFn: () => dgApi.finalize(shipmentId, { idempotencyKey: idem.key() }),
    onSuccess: async (data) => {
      idem.reset();
      qc.setQueryData(dgDeclarationKey(shipmentId), data.declaration);
      await Promise.all([SHIPMENTS_DOMAIN, ["documents"], ["generated-documents"], ["approvals"]].map((queryKey) => qc.invalidateQueries({ queryKey, predicate: (q) => q.queryKey[1] !== "dg-declaration" })));
    },
  });
}

export function useProductDangerousGoods(productId: string | null | undefined) {
  return useQuery({
    queryKey: ["products", "get_dangerous_goods", { path: { product_id: productId ?? "" } }],
    queryFn: ({ signal }) => dgApi.productDg(productId!, signal),
    enabled: !!productId,
  });
}
