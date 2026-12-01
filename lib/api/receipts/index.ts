/** Receipts (RCP-01…03): payments received, allocation, statements; interface, adapters, hooks and rules. */
import { registerMoneyStream } from "@/lib/api/payments/stream";
import { registerReceiptMockOps } from "./mock";

registerReceiptMockOps();
registerMoneyStream();

export type * from "./api";
export { receiptsApi, receiptsMock, registerReceiptMockOps } from "./mock";
export { receiptsHttp } from "./http";
export * from "./hooks";
export * from "./logic";
