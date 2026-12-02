/** The transport-documents adapter (http or mock per call). Importing it registers the mock behind the typed operations. */
import { byMode } from "@/lib/api/shipment-ops/adapter";
import { registerShipmentOpsStream } from "@/lib/api/shipment-ops/stream";
import { httpTransportDocumentsApi, type TransportDocumentsApi } from "./api";
import { mockTransportDocumentsApi, registerTransportDocumentMocks } from "./mock";

registerShipmentOpsStream();

registerTransportDocumentMocks();

export const transportDocumentsApi: TransportDocumentsApi = byMode(httpTransportDocumentsApi, mockTransportDocumentsApi);
