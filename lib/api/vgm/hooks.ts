"use client";

/** VGM hooks (SHP-12). Declaring drafts a document and its approval, so documents and approvals refresh too. */
import type { WriteOpts } from "@/lib/api/shipment-ops/adapter";
import { patchById, useOpsMutation } from "@/lib/api/shipment-ops/hooks";
import { containersKey } from "@/lib/api/containers/hooks";
import type { Container } from "@/lib/api/containers/types";
import { vgmApi } from "./adapter";
import type { VgmDeclarationResult, VgmDeclareInput as VgmDeclare } from "./types";

export function useDeclareVgm(shipmentId: string) {
  return useOpsMutation<{ containerId: string; body: VgmDeclare; opts?: WriteOpts }, VgmDeclarationResult>({
    shipmentId,
    create: true,
    mutationFn: ({ containerId, body, opts }, { idempotencyKey }) => vgmApi.declare(shipmentId, containerId, body, { ...opts, idempotencyKey }),
    optimistic: {
      key: () => containersKey(shipmentId),
      apply: (old, { containerId, body }) =>
        patchById<Container>(old, containerId, (c) => ({
          ...c,
          vgm_method: body.method,
          vgm_weight: body.verified_gross_mass == null ? c.vgm_weight : String(body.verified_gross_mass),
          vgm_submitted_at: body.submitted_at ?? null,
        })),
    },
    settle: (qc, data, { containerId }) => {
      qc.setQueriesData({ queryKey: containersKey(shipmentId) }, (old: unknown) => patchById<Container>(old, containerId, (c) => ({ ...c, vgm_declaration: data.declaration })));
    },
    invalidate: () => [["documents"], ["generated-documents"], ["approvals"]],
  });
}
