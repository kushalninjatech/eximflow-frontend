/** Proceeds (RLS-01…05): realisation, inward remittances, certificates, requests; adapters, hooks and pack rules. */
import { registerMoneyStream } from "@/lib/api/payments/stream";
import { registerProceedsMockOps } from "./mock";

registerProceedsMockOps();
registerMoneyStream();

export type * from "./api";
export { proceedsApi, proceedsMock, registerProceedsMockOps } from "./mock";
export { proceedsHttp } from "./http";
export * from "./hooks";
export * from "./logic";
