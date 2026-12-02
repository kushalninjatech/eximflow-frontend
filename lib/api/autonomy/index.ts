/**
 * Autonomy (plan §6.7–6.8; AI-06 policies, AI-12 accuracy, AI-13 readiness, the autonomy matrix and the
 * "Never automatic" list): policy writes, earned-autonomy proposals, gates, shadow-mode accuracy, AI limits.
 *
 *   import { useSetPolicy, useAutonomySuggestions, useAccuracy } from "@/lib/api/autonomy";
 *   import { buildMatrix, raiseRefusal, decideRoute } from "@/lib/api/autonomy/logic";
 *   import { NEVER_AUTOMATIC, GATES, deskOf } from "@/lib/api/autonomy/catalogue";
 */
export type * from "./types";
export * from "./catalogue";
export type { AutonomyApi } from "./api";
export { autonomyApi } from "./adapter";
export { httpAutonomyApi } from "./http";
export { mockAutonomyApi } from "./mock/adapter";
export { resetAutonomyMock, setMockEvidence } from "./mock/state";
export { autonomyKeys, registerAutonomyStream } from "./keys";
export * from "./hooks";
