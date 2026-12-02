/**
 * Shipping instructions (SHP-13). The SI document is drafted through compose (`generate_document` with
 * type SI) and sent to the shipment's forwarder with `send_shipping_instructions` (the person's send is the
 * approval; the outbox keeps an undo window). The editable draft has no route in openapi.json yet.
 */
import { callOp } from "@/lib/api/core/ops";
import { request, send as sendRequest } from "@/lib/api/core/http";
import { extra, type Versioned, type WriteOpts } from "@/lib/api/shipment-ops/adapter";
import type { GeneratedDocument, OutboundMessage, ShippingInstructions, ShippingInstructionsSendInput, ShippingInstructionsWrite } from "./types";

export interface ShippingInstructionsApi {
  /** The SI draft, pre-filled from master data until someone edits it. */
  get(shipmentId: string, signal?: AbortSignal): Promise<ShippingInstructions>;
  /** Save the person's corrections (`ifMatch` = the SI's own ETag, `W/"<version>"`). */
  save(shipmentId: string, body: ShippingInstructionsWrite, opts?: WriteOpts): Promise<Versioned<ShippingInstructions>>;
  /**
   * generate_document: POST /documents/generate {type: "SI", shipment_id} — drafts the SI document. `aiAssist`
   * lets the AI fill free-text fields (the AI twin; needs the document_drafting feature).
   */
  draft(shipmentId: string, opts?: WriteOpts & { aiAssist?: boolean }): Promise<GeneratedDocument>;
  /** send_shipping_instructions: POST /shipments/{shipment_id}/send-shipping-instructions. */
  send(shipmentId: string, body: ShippingInstructionsSendInput, opts?: WriteOpts): Promise<OutboundMessage>;
}

const enc = encodeURIComponent;

export const httpShippingInstructionsApi: ShippingInstructionsApi = {
  // MOCK: GET /shipments/{shipment_id}/shipping-instructions not in openapi.json
  get: (shipmentId, signal) => request<ShippingInstructions>(`/shipments/${enc(shipmentId)}/shipping-instructions`, { signal }),
  // MOCK: PUT /shipments/{shipment_id}/shipping-instructions not in openapi.json
  save: async (shipmentId, body, opts) => {
    const r = await sendRequest<ShippingInstructions>(`/shipments/${enc(shipmentId)}/shipping-instructions`, { method: "PUT", body, ...extra(opts) });
    return { data: r.data, etag: r.etag };
  },
  draft: (shipment_id, opts) => callOp("generate_document", { body: { type: "SI", shipment_id, ai_assist: opts?.aiAssist ?? false }, ...extra(opts) }),
  send: (shipment_id, body, opts) => callOp("send_shipping_instructions", { path: { shipment_id }, body: { channel: "email", confirm_first_contact: false, ...body }, ...extra(opts) }),
};
