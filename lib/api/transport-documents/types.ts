import type { Schema } from "@/lib/api/core/typed";

export type TransportDocument = Schema<"TransportDocumentRead">;
export type TransportDocumentCreate = Schema<"TransportDocumentCreate">;
/** TransportDocumentCreate with `document_type_code` optional (defaults to BL). */
export type TransportDocumentCreateInput = Omit<TransportDocumentCreate, "document_type_code"> & Partial<Pick<TransportDocumentCreate, "document_type_code">>;
export type TransportDocumentUpdate = Schema<"TransportDocumentUpdate">;
export type TransportDocumentIssue = Schema<"TransportDocumentIssue">;
export type TransportDocumentRelease = Schema<"TransportDocumentRelease">;
export type TransportDocumentStatus = Schema<"TransportDocumentStatus">;
export type TransportDocumentType = Schema<"TransportDocumentType">;
export type TransportDocumentLevel = Schema<"TransportDocumentLevel">;
export type BlForm = Schema<"BlForm">;
export type ReleaseMethod = Schema<"ReleaseMethod">;
export type FreightTerms = Schema<"FreightTerms">;
