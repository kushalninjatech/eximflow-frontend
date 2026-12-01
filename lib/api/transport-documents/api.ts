/**
 * Transport documents (SHP-14): BL / AWB / CMR / CIM records, draft received → draft approved → issued →
 * released. Writes check the shipment's version (`ifMatch`) and return its new ETag.
 */
import { callOp } from "@/lib/api/core/ops";
import { extra, withEtag, type Versioned, type WriteOpts } from "@/lib/api/shipment-ops/adapter";
import type { TransportDocument, TransportDocumentCreateInput, TransportDocumentIssue, TransportDocumentRelease, TransportDocumentUpdate } from "./types";

export interface TransportDocumentsApi {
  /** list_transport_documents: GET /shipments/{shipment_id}/transport-documents. */
  list(shipmentId: string, signal?: AbortSignal): Promise<TransportDocument[]>;
  /** get_transport_document: GET …/transport-documents/{transport_document_id}. */
  get(shipmentId: string, id: string, signal?: AbortSignal): Promise<TransportDocument>;
  /** create_transport_document: POST …/transport-documents — record it when the draft arrives. */
  create(shipmentId: string, body: TransportDocumentCreateInput, opts?: WriteOpts): Promise<Versioned<TransportDocument>>;
  /** update_transport_document: PATCH …/{id} — a printed-field change sends an approved draft back to draft. */
  update(shipmentId: string, id: string, body: TransportDocumentUpdate, opts?: WriteOpts): Promise<Versioned<TransportDocument>>;
  /** approve_transport_document_draft: POST …/{id}/approve-draft. */
  approveDraft(shipmentId: string, id: string, opts?: WriteOpts): Promise<Versioned<TransportDocument>>;
  /** issue_transport_document: POST …/{id}/issue — number, date and place of issue, on-board date, originals. */
  issue(shipmentId: string, id: string, body: TransportDocumentIssue, opts?: WriteOpts): Promise<Versioned<TransportDocument>>;
  /** release_transport_document: POST …/{id}/release — originals couriered, telex release, sea waybill… */
  release(shipmentId: string, id: string, body: TransportDocumentRelease, opts?: WriteOpts): Promise<Versioned<TransportDocument>>;
}

export const httpTransportDocumentsApi: TransportDocumentsApi = {
  list: (shipment_id, signal) => callOp("list_transport_documents", { path: { shipment_id }, signal }),
  get: (shipment_id, transport_document_id, signal) => callOp("get_transport_document", { path: { shipment_id, transport_document_id }, signal }),
  create: (shipment_id, body, opts) => withEtag("create_transport_document", { path: { shipment_id }, body: { document_type_code: "BL", ...body }, ...extra(opts) }),
  update: (shipment_id, transport_document_id, body, opts) => withEtag("update_transport_document", { path: { shipment_id, transport_document_id }, body, ...extra(opts) }),
  approveDraft: (shipment_id, transport_document_id, opts) => withEtag("approve_transport_document_draft", { path: { shipment_id, transport_document_id }, ...extra(opts) }),
  issue: (shipment_id, transport_document_id, body, opts) => withEtag("issue_transport_document", { path: { shipment_id, transport_document_id }, body, ...extra(opts) }),
  release: (shipment_id, transport_document_id, body, opts) => withEtag("release_transport_document", { path: { shipment_id, transport_document_id }, body, ...extra(opts) }),
};
