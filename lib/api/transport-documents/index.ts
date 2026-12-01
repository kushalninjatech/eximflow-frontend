/**
 * Transport documents (Group H: SHP-14): BL / AWB / CMR / CIM from draft to release.
 *
 *   import { useTransportDocuments, useIssueTransportDocument, nextAction, validateAwbNumber } from "@/lib/api/transport-documents";
 */
export type * from "./types";
export type { TransportDocumentsApi } from "./api";
export { httpTransportDocumentsApi } from "./api";
export { mockTransportDocumentsApi, registerTransportDocumentMocks } from "./mock";
export { transportDocumentsApi } from "./adapter";
export * from "./logic";
export * from "./hooks";
