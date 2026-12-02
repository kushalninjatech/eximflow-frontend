/**
 * Sales (Group F) shared layer: the pipeline (SAL-01), exact pricing and costing, status machines,
 * Incoterm rules, conversions along the chain, Draft with AI, live-update keys and the mock
 * database the enquiry, quotation and sales-order adapters share.
 *
 * Domain modules: `@/lib/api/enquiries`, `@/lib/api/quotations`, `@/lib/api/sales-orders`.
 */
export type * from "./types";
export * from "./decimal";
export * from "./pricing";
export * from "./costing";
export * from "./incoterms";
export * from "./states";
export * from "./conversions";
export * from "./pipeline";
export * from "./hooks";
export * from "./stream";
export { applyDraft, draftConfidence, requestAiDraft, type AiDraft, type AiDraftField, type AiDraftRequest, type AiDraftKind } from "./ai-drafts";
export { resetSalesMock, salesDb } from "./mock/db";
export { minorUnits, isKnownCurrency } from "./currency";
export * from "./directory";
