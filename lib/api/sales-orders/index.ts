/** Sales orders and proforma invoices (SO-01…SO-08, PI-01, PI-02): interface, adapters, hooks and logic. */
export type * from "./api";
export { salesOrdersApi, salesOrdersMock, registerSalesOrderMockOps } from "./mock";
export { salesOrdersHttp } from "./http";
export * from "./hooks";
export * from "./logic";
export { applyDraft, draftConfidence, type ProformaDraftPayload } from "@/lib/api/sales/ai-drafts";
