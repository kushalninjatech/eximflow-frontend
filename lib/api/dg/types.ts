import type { Schema } from "@/lib/api/core/typed";

export type DGInfo = Schema<"DGInfoRead">;
export type GeneratedDocument = Schema<"GeneratedDocumentRead">;

/*
 * The dangerous goods declaration (SHP-20, IMDG Code 5.4.1). Not in openapi.json beyond the product DG data
 * (`GET /products/{id}/dangerous-goods`) and the DGD document compose drafts (`POST /documents/generate
 * {type: "DGD"}`). The declaration's own fields (emergency contact, signatory, per-line quantities and
 * containers) are read and saved through `GET/PUT /shipments/{id}/dg-declaration` (marked // MOCK:).
 */

export interface DgDeclarationLine {
  line_id: string;
  line_no: number;
  product_id: string | null;
  un_number: string;
  proper_shipping_name: string;
  /** Technical name in brackets for n.o.s. entries. */
  technical_name: string | null;
  imdg_class: string;
  subsidiary_risks: string[];
  packing_group: string | null;
  flash_point_c: string | null;
  ems: string | null;
  marine_pollutant: boolean;
  limited_quantity: boolean;
  packages_count: number;
  package_type: string | null;
  /** Net quantity of dangerous goods (mass or volume) and its Rec 20 unit. */
  net_quantity: string | null;
  net_quantity_unit: string | null;
  gross_weight_kg: string | null;
  container_ids: string[];
}

export type DgDeclarationStatus = "draft" | "final";

export interface DgDeclaration {
  shipment_id: string;
  version: number;
  status: DgDeclarationStatus;
  lines: DgDeclarationLine[];
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  signatory_name: string | null;
  signatory_position: string | null;
  place_of_signing: string | null;
  signed_at: string | null;
  /** Container/vehicle packing certificate (IMDG 5.4.2), per container packed with DG. */
  packing_certificate_name: string | null;
  additional_information: string | null;
  document_id: string | null;
  generated_document_id: string | null;
  doc_number: string | null;
  approval_id: string | null;
  finalized_at: string | null;
  updated_at: string;
}

export type DgDeclarationWrite = Partial<
  Pick<
    DgDeclaration,
    | "emergency_contact_name"
    | "emergency_contact_phone"
    | "signatory_name"
    | "signatory_position"
    | "place_of_signing"
    | "packing_certificate_name"
    | "additional_information"
  >
> & {
  lines?: Pick<DgDeclarationLine, "line_id" | "technical_name" | "limited_quantity" | "net_quantity" | "net_quantity_unit">[];
  /** A final declaration changes only with a reason; it goes back to draft. */
  revision_reason?: string | null;
};

/** Finalizing drafts the DGD document through compose; its approval sends it on. */
export interface DgDeclarationFinalized {
  declaration: DgDeclaration;
  generated: GeneratedDocument;
}
