/** The transport-documents adapter (http or mock per call). Importing it registers the mock behind the typed operations. */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { httpTransportDocumentsApi, type TransportDocumentsApi } from "./api";
import { mockTransportDocumentsApi, registerTransportDocumentMocks } from "./mock";

registerTransportDocumentMocks();

export const transportDocumentsApi: TransportDocumentsApi = byMode(httpTransportDocumentsApi, mockTransportDocumentsApi);
