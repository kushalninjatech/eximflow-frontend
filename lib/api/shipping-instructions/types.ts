import type { Schema } from "@/lib/api/core/typed";

export type ShippingInstructionsSend = Schema<"ShippingInstructionsSend">;
/** ShippingInstructionsSend with `channel` (email) and `confirm_first_contact` (false) optional. */
export type ShippingInstructionsSendInput = Omit<ShippingInstructionsSend, "channel" | "confirm_first_contact"> & Partial<Pick<ShippingInstructionsSend, "channel" | "confirm_first_contact">>;
export type OutboundMessage = Schema<"OutboundMessageRead">;
export type MessageChannel = Schema<"MessageChannel">;
export type GeneratedDocument = Schema<"GeneratedDocumentRead">;
export type BlForm = Schema<"BlForm">;
export type FreightTerms = Schema<"FreightTerms">;
export type TransportDocumentType = Schema<"TransportDocumentType">;

/*
 * The editable shipping-instructions draft (SHP-13). Not in openapi.json: the backend drafts the SI document
 * through compose (`POST /documents/generate {type: "SI"}`) from master data, and sends it with
 * `POST /shipments/{id}/send-shipping-instructions`. The fields a person corrects before sending have no route
 * yet, so the http adapter calls `GET/PUT /shipments/{id}/shipping-instructions` (marked // MOCK:).
 */

export interface SiCargoRow {
  line_id: string;
  line_no: number;
  description: string;
  hs_code: string | null;
  marks: string | null;
  packages_count: number | null;
  package_type: string | null;
  net_weight: string | null;
  gross_weight: string | null;
  weight_unit: string | null;
  volume: string | null;
  volume_unit: string | null;
}

export interface SiContainerRow {
  container_id: string;
  container_number: string | null;
  size_type: string | null;
  seal_numbers: string[];
  packages: number;
  gross_weight: string | null;
  vgm_weight: string | null;
  weight_unit: string | null;
}

/** draft: edited since the last document; drafted: the document matches; sent: sent to the forwarder. */
export type SiStatus = "draft" | "drafted" | "sent";

export interface ShippingInstructions {
  shipment_id: string;
  version: number;
  status: SiStatus;
  shipper: string;
  consignee: string;
  notify: string | null;
  also_notify: string | null;
  transport_document_type: TransportDocumentType;
  bl_form: BlForm | null;
  originals_count: number | null;
  copies_count: number | null;
  freight_terms: FreightTerms | null;
  freight_payable_at: string | null;
  booking_number: string | null;
  vessel_name: string | null;
  voyage_no: string | null;
  port_of_loading: string;
  port_of_discharge: string;
  place_of_receipt: string | null;
  place_of_delivery: string | null;
  cargo: SiCargoRow[];
  containers: SiContainerRow[];
  shipping_marks: string | null;
  lc_number: string | null;
  lc_clauses: string | null;
  special_instructions: string | null;
  /** Fields that differ from what master data pre-fills (the person corrected them). */
  edited_fields: string[];
  /** The current SI document (compose) and its generated version, once drafted. */
  document_id: string | null;
  /** The SI `version` the document was drafted from: older than `version` means edits since — draft again. */
  drafted_version: number | null;
  generated_document_id: string | null;
  doc_number: string | null;
  sent_message_id: string | null;
  sent_at: string | null;
  updated_at: string;
  /** What master data pre-fills for each edited field ("Reset to master data"). */
  master_values?: Partial<Record<string, string | number | null>>;
}

/** What a person may change (PUT body). Cargo and containers come from the shipment and aren't edited here. */
export type ShippingInstructionsWrite = Partial<
  Pick<
    ShippingInstructions,
    | "shipper"
    | "consignee"
    | "notify"
    | "also_notify"
    | "transport_document_type"
    | "bl_form"
    | "originals_count"
    | "copies_count"
    | "freight_terms"
    | "freight_payable_at"
    | "place_of_receipt"
    | "place_of_delivery"
    | "shipping_marks"
    | "lc_clauses"
    | "special_instructions"
  >
>;

/** The SI fields a person can edit (also the keys of `edited_fields`). */
export const SI_EDITABLE_FIELDS = [
  "shipper",
  "consignee",
  "notify",
  "also_notify",
  "transport_document_type",
  "bl_form",
  "originals_count",
  "copies_count",
  "freight_terms",
  "freight_payable_at",
  "place_of_receipt",
  "place_of_delivery",
  "shipping_marks",
  "lc_clauses",
  "special_instructions",
] as const satisfies readonly (keyof ShippingInstructionsWrite)[];

export type SiEditableField = (typeof SI_EDITABLE_FIELDS)[number];
