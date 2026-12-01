/**
 * VGM per container (SHP-12). `declare_vgm` validates and computes the declaration (method 1 or 2), drafts the
 * container's VGM document through compose (its approval comes back as `approval_id`) and records it on the
 * container. The container's current declaration is on `ContainerRead.vgm_declaration`.
 */
import { extra, withEtag, type Versioned, type WriteOpts } from "@/lib/api/shipment-ops/adapter";
import type { VgmDeclarationResult, VgmDeclareInput } from "./types";

export interface VgmApi {
  /** declare_vgm: POST /shipments/{shipment_id}/containers/{container_id}/vgm. */
  declare(shipmentId: string, containerId: string, body: VgmDeclareInput, opts?: WriteOpts): Promise<Versioned<VgmDeclarationResult>>;
}

export const httpVgmApi: VgmApi = {
  declare: (shipment_id, container_id, body, opts) => withEtag("declare_vgm", { path: { shipment_id, container_id }, body: { mass_unit: "KGM", ...body }, ...extra(opts) }),
};
