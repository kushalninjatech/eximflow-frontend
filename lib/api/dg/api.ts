/**
 * Dangerous goods declaration (SHP-20). The DG data per product is `get_dangerous_goods`; the DGD document is
 * drafted through compose (`generate_document` with type DGD). The declaration's own fields have no route in
 * openapi.json yet.
 */
import { callOp } from "@/lib/api/core/ops";
import { request, send } from "@/lib/api/core/http";
import { extra, type Versioned, type WriteOpts } from "@/lib/api/shipment-ops/adapter";
import type { DGInfo, DgDeclaration, DgDeclarationFinalized, DgDeclarationWrite } from "./types";

export interface DgApi {
  /** The shipment's DG declaration, lines built from the products' DG data and the containers. */
  get(shipmentId: string, signal?: AbortSignal): Promise<DgDeclaration>;
  /** Save emergency contact, signatory and per-line details (`ifMatch` = the declaration's ETag). */
  save(shipmentId: string, body: DgDeclarationWrite, opts?: WriteOpts): Promise<Versioned<DgDeclaration>>;
  /** Finalize: generate_document {type: "DGD"} drafts the declaration document and its approval. */
  finalize(shipmentId: string, opts?: WriteOpts): Promise<DgDeclarationFinalized>;
  /** get_dangerous_goods: GET /products/{product_id}/dangerous-goods (products' PRD-03d data). */
  productDg(productId: string, signal?: AbortSignal): Promise<DGInfo>;
}

const enc = encodeURIComponent;

export const httpDgApi: DgApi = {
  // MOCK: GET /shipments/{shipment_id}/dg-declaration not in openapi.json
  get: (shipmentId, signal) => request<DgDeclaration>(`/shipments/${enc(shipmentId)}/dg-declaration`, { signal }),
  // MOCK: PUT /shipments/{shipment_id}/dg-declaration not in openapi.json
  save: async (shipmentId, body, opts) => {
    const r = await send<DgDeclaration>(`/shipments/${enc(shipmentId)}/dg-declaration`, { method: "PUT", body, ...extra(opts) });
    return { data: r.data, etag: r.etag };
  },
  finalize: async (shipment_id, opts) => {
    const generated = await callOp("generate_document", { body: { type: "DGD", shipment_id, ai_assist: false }, ...extra(opts) });
    const declaration = await httpDgApi.get(shipment_id);
    return { declaration, generated };
  },
  productDg: (product_id, signal) => callOp("get_dangerous_goods", { path: { product_id }, signal }),
};
