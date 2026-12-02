/**
 * AI activity and runs (plan §6.6): the runs list, run detail, and every record's AI activity feed.
 * All endpoints are MOCK until the backend publishes them (see types.ts).
 */
export type * from "./types";
export type { AiRunsApi } from "./api";
export { aiRunsApi } from "./adapter";
export { httpAiRunsApi } from "./http";
export { mockAiRunsApi } from "./mock/adapter";
export { resetAiRunsMock, outcomeFromApproval } from "./mock/state";
export { aiRunsKeys, registerAiRunsStream } from "./keys";
export * from "./logic";
export * from "./hooks";
