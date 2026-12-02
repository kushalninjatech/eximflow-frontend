/** Incentives (INC-01…03), licences (LIC-01…03) and the compliance calendar (CMP-01): adapters, hooks, pack rules. */
import { registerMoneyStream } from "@/lib/api/payments/stream";
import { registerIncentiveMockOps } from "./mock";

registerIncentiveMockOps();
registerMoneyStream();

export type * from "./api";
export { incentivesApi, incentivesMock, registerIncentiveMockOps } from "./mock";
export { incentivesHttp } from "./http";
export * from "./hooks";
export * from "./logic";
